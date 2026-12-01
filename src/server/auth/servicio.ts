import type { PrismaClient, Rol, User } from "@/generated/prisma/client";
import type { Kv } from "@/server/kv";
import { cifrar, descifrar } from "@/server/crypto/cifrado";
import { generarToken, sha256 } from "@/server/crypto/tokens";
import { slugDisponible, slugSimple } from "@/lib/slug";
import {
  hashContrasena,
  MENSAJES_RECHAZO,
  revisarContrasena,
  verificarContraHashFalso,
  verificarContrasena,
} from "./password";
import {
  BLOQUEO,
  debeRefrescar,
  estadoSesion,
  INVITACION_HORAS,
  normalizarEmail,
  RECUPERACION_MINUTOS,
  requiereSegundoFactor,
  SEGUNDO_FACTOR_PENDIENTE_SEG,
  SESION,
} from "./politica";
import {
  generarCodigosRecuperacion,
  generarSecretoTotp,
  hashCodigoRecuperacion,
  verificarTotp,
} from "./totp";

/**
 * Acceso al panel (13.1). Todas las dependencias se inyectan para poder probarlo contra una base
 * de pruebas sin Redis ni correo reales.
 */

export interface DependenciasAuth {
  prisma: PrismaClient;
  kv: Kv;
  claveCifrado: string;
  enviarCorreo: (c: { para: string; asunto: string; texto: string }) => Promise<boolean>;
  urlAbsoluta: (ruta: string) => string;
  auditar: (e: {
    accion: string;
    userId?: string | null;
    entidad?: string;
    entidadId?: string;
    detalles?: Record<string, unknown>;
  }) => Promise<void>;
  ahora?: () => Date;
}

export const ERROR_GENERICO_LOGIN = "Correo o contraseña incorrectos, o la cuenta está bloqueada temporalmente.";

export type ResultadoLogin =
  | { tipo: "error"; mensaje: string }
  | { tipo: "segundo_factor"; tokenPendiente: string }
  | { tipo: "configurar_2fa"; tokenPendiente: string }
  | { tipo: "sesion"; sesion: SesionCreada };

export interface SesionCreada {
  token: string;
  sesionId: string;
  dispositivoToken: string;
  dispositivoNuevo: boolean;
}

interface Pendiente {
  userId: string;
  configurar: boolean;
  // Secreto TOTP propuesto mientras la persona lo configura (cifrado)
  secretoPropuesto?: string;
}

export function crearServicioAuth(d: DependenciasAuth) {
  const ahora = () => d.ahora?.() ?? new Date();
  const llaveFallos = (email: string) => `auth:fallos:${sha256(email)}`;
  const llaveBloqueo = (email: string) => `auth:bloqueo:${sha256(email)}`;
  const llavePendiente = (token: string) => `auth:2fa:${sha256(token)}`;
  const llavePasoTotp = (userId: string, paso: number) => `auth:totp-usado:${userId}:${paso}`;

  async function registrarFallo(email: string, userId: string | null) {
    const fallos = await d.kv.incr(llaveFallos(email), BLOQUEO.duracionSeg);
    await d.auditar({ accion: "sesion.fallida", userId, detalles: { fallos } });
    if (fallos >= BLOQUEO.intentos) {
      await d.kv.set(llaveBloqueo(email), "1", BLOQUEO.duracionSeg);
      await d.kv.del(llaveFallos(email));
      await d.auditar({ accion: "sesion.bloqueo", userId });
    }
  }

  async function guardarPendiente(p: Pendiente): Promise<string> {
    const token = generarToken();
    await d.kv.set(llavePendiente(token), JSON.stringify(p), SEGUNDO_FACTOR_PENDIENTE_SEG);
    return token;
  }

  async function leerPendiente(token: string): Promise<Pendiente | null> {
    const crudo = await d.kv.get(llavePendiente(token));
    return crudo ? (JSON.parse(crudo) as Pendiente) : null;
  }

  /** Un código TOTP solo se acepta una vez (aunque siga vigente). */
  async function consumirTotp(userId: string, secreto: string, codigo: string): Promise<boolean> {
    const paso = verificarTotp(secreto, codigo, ahora().getTime());
    if (paso === null) return false;
    return d.kv.setSiNoExiste(llavePasoTotp(userId, paso), "1", 120);
  }

  async function consumirCodigoRecuperacion(userId: string, codigo: string): Promise<boolean> {
    const r = await d.prisma.recoveryCode.updateMany({
      where: { userId, codeHash: hashCodigoRecuperacion(codigo), usadoEn: null },
      data: { usadoEn: ahora() },
    });
    if (r.count === 1) await d.auditar({ accion: "2fa.codigo_recuperacion_usado", userId });
    return r.count === 1;
  }

  async function crearSesion(
    user: Pick<User, "id" | "email" | "nombre">,
    contexto: { userAgent?: string | null; dispositivoToken?: string | null },
  ): Promise<SesionCreada> {
    const t = ahora();
    // Dispositivo: si la cookie no corresponde a uno conocido, es nuevo y se avisa por correo.
    let dispositivoToken = contexto.dispositivoToken ?? null;
    let dispositivo = dispositivoToken
      ? await d.prisma.trustedDevice.findUnique({
          where: { userId_hash: { userId: user.id, hash: sha256(dispositivoToken) } },
        })
      : null;
    const dispositivoNuevo = !dispositivo;
    if (!dispositivo) {
      dispositivoToken = generarToken();
      dispositivo = await d.prisma.trustedDevice.create({
        data: { userId: user.id, hash: sha256(dispositivoToken), userAgent: contexto.userAgent?.slice(0, 300) },
      });
    } else {
      await d.prisma.trustedDevice.update({ where: { id: dispositivo.id }, data: { ultimaVez: t } });
    }

    // Token nuevo en cada inicio de sesión (el identificador cambia al entrar).
    const token = generarToken();
    const sesion = await d.prisma.session.create({
      data: {
        tokenHash: sha256(token),
        userId: user.id,
        ultimaVez: t,
        expiraEn: new Date(t.getTime() + SESION.duracionMaximaMs),
        userAgent: contexto.userAgent?.slice(0, 300),
        dispositivoId: dispositivo.id,
      },
    });
    await d.auditar({ accion: "sesion.iniciada", userId: user.id, entidad: "Session", entidadId: sesion.id });

    if (dispositivoNuevo) {
      const yaTeniaDispositivos = (await d.prisma.trustedDevice.count({ where: { userId: user.id } })) > 1;
      if (yaTeniaDispositivos) {
        await d.enviarCorreo({
          para: user.email,
          asunto: "Nuevo inicio de sesión en el panel de Vertex",
          texto:
            `Hola, ${user.nombre}.\n\nAlguien entró a tu cuenta del panel desde un dispositivo nuevo ` +
            `(${contexto.userAgent?.slice(0, 120) ?? "navegador desconocido"}).\n\n` +
            `Si fuiste tú, no tienes que hacer nada. Si no, entra al panel, cambia tu contraseña y usa ` +
            `"Cerrar todas mis sesiones": ${d.urlAbsoluta("/admin/cuenta")}`,
        });
      }
    }
    return { token, sesionId: sesion.id, dispositivoToken: dispositivoToken!, dispositivoNuevo };
  }

  return {
    crearSesion,

    async iniciarSesion(entrada: {
      email: string;
      password: string;
      userAgent?: string | null;
      dispositivoToken?: string | null;
    }): Promise<ResultadoLogin> {
      const email = normalizarEmail(entrada.email);
      const error = { tipo: "error", mensaje: ERROR_GENERICO_LOGIN } as const;

      if (await d.kv.get(llaveBloqueo(email))) {
        await verificarContraHashFalso(entrada.password);
        return error;
      }

      const user = await d.prisma.user.findFirst({ where: { email, deletedAt: null } });
      if (!user?.passwordHash || !user.activo) {
        await verificarContraHashFalso(entrada.password);
        await registrarFallo(email, user?.id ?? null);
        return error;
      }
      if (!(await verificarContrasena(user.passwordHash, entrada.password))) {
        await registrarFallo(email, user.id);
        return error;
      }
      await d.kv.del(llaveFallos(email));

      if (user.totpSecret) {
        return { tipo: "segundo_factor", tokenPendiente: await guardarPendiente({ userId: user.id, configurar: false }) };
      }
      if (requiereSegundoFactor(user.rol)) {
        return { tipo: "configurar_2fa", tokenPendiente: await guardarPendiente({ userId: user.id, configurar: true }) };
      }
      return { tipo: "sesion", sesion: await crearSesion(user, entrada) };
    },

    /** Segundo paso del login: código TOTP o código de recuperación. */
    async verificarSegundoFactor(entrada: {
      tokenPendiente: string;
      codigo: string;
      userAgent?: string | null;
      dispositivoToken?: string | null;
    }): Promise<{ ok: true; sesion: SesionCreada } | { ok: false; mensaje: string; caducado?: boolean }> {
      const pendiente = await leerPendiente(entrada.tokenPendiente);
      if (!pendiente || pendiente.configurar) {
        return { ok: false, caducado: true, mensaje: "El tiempo para escribir el código terminó. Vuelve a entrar." };
      }
      const user = await d.prisma.user.findFirst({ where: { id: pendiente.userId, activo: true, deletedAt: null } });
      if (!user?.totpSecret) return { ok: false, caducado: true, mensaje: "Vuelve a entrar." };

      const secreto = descifrar(user.totpSecret, d.claveCifrado);
      const codigo = entrada.codigo.trim();
      const valido = /^\d[\d\s]{5,6}$/.test(codigo)
        ? await consumirTotp(user.id, secreto, codigo)
        : await consumirCodigoRecuperacion(user.id, codigo);

      if (!valido) {
        await registrarFallo(user.email, user.id);
        if (await d.kv.get(llaveBloqueo(user.email))) {
          await d.kv.del(llavePendiente(entrada.tokenPendiente));
          return { ok: false, caducado: true, mensaje: ERROR_GENERICO_LOGIN };
        }
        return { ok: false, mensaje: "El código no es válido. Revisa tu aplicación de autenticación." };
      }
      await d.kv.del(llavePendiente(entrada.tokenPendiente));
      return { ok: true, sesion: await crearSesion(user, entrada) };
    },

    /** Propone un secreto TOTP nuevo para configurar (login de alguien sin 2FA o invitación). */
    async proponerSecretoTotp(tokenPendiente: string): Promise<{ secreto: string; email: string } | null> {
      const p = await leerPendiente(tokenPendiente);
      if (!p?.configurar) return null;
      const user = await d.prisma.user.findUnique({ where: { id: p.userId } });
      if (!user) return null;
      const secreto = p.secretoPropuesto ? descifrar(p.secretoPropuesto, d.claveCifrado) : generarSecretoTotp();
      if (!p.secretoPropuesto) {
        await d.kv.set(
          llavePendiente(tokenPendiente),
          JSON.stringify({ ...p, secretoPropuesto: cifrar(secreto, d.claveCifrado) }),
          SEGUNDO_FACTOR_PENDIENTE_SEG * 2,
        );
      }
      return { secreto, email: user.email };
    },

    /** Activa el TOTP propuesto si el código coincide. Regresa los códigos de recuperación (se muestran una vez). */
    async activarSegundoFactor(entrada: {
      tokenPendiente: string;
      codigo: string;
      userAgent?: string | null;
      dispositivoToken?: string | null;
    }): Promise<{ ok: true; codigos: string[]; sesion: SesionCreada } | { ok: false; mensaje: string; caducado?: boolean }> {
      const p = await leerPendiente(entrada.tokenPendiente);
      if (!p?.configurar || !p.secretoPropuesto) {
        return { ok: false, caducado: true, mensaje: "El tiempo para configurar terminó. Vuelve a empezar." };
      }
      const secreto = descifrar(p.secretoPropuesto, d.claveCifrado);
      if (!(await consumirTotp(p.userId, secreto, entrada.codigo))) {
        return { ok: false, mensaje: "El código no coincide. Revisa que la hora de tu teléfono sea correcta." };
      }
      const codigos = generarCodigosRecuperacion();
      const user = await d.prisma.$transaction(async (tx) => {
        await tx.recoveryCode.deleteMany({ where: { userId: p.userId } });
        await tx.recoveryCode.createMany({
          data: codigos.map((c) => ({ userId: p.userId, codeHash: hashCodigoRecuperacion(c) })),
        });
        return tx.user.update({
          where: { id: p.userId },
          data: { totpSecret: p.secretoPropuesto, totpActivadoEn: ahora() },
        });
      });
      await d.kv.del(llavePendiente(entrada.tokenPendiente));
      await d.auditar({ accion: "2fa.activado", userId: user.id });
      return { ok: true, codigos, sesion: await crearSesion(user, entrada) };
    },

    /** Lee la sesión de la cookie. Renueva la última actividad cada 5 minutos. */
    async obtenerSesion(token: string | undefined | null) {
      if (!token) return null;
      const sesion = await d.prisma.session.findUnique({
        where: { tokenHash: sha256(token) },
        include: { user: true },
      });
      if (!sesion || sesion.deletedAt) return null;
      const t = ahora();
      if (estadoSesion(sesion, t) !== "valida") return null;
      if (!sesion.user.activo || sesion.user.deletedAt) return null;
      if (debeRefrescar(sesion.ultimaVez, t)) {
        await d.prisma.session.update({ where: { id: sesion.id }, data: { ultimaVez: t } });
      }
      const { user, ...resto } = sesion;
      return { sesion: resto, usuario: user };
    },

    async cerrarSesion(sesionId: string, userId: string) {
      await d.prisma.session.updateMany({ where: { id: sesionId, userId }, data: { revocadaEn: ahora() } });
      await d.auditar({ accion: "sesion.cerrada", userId, entidad: "Session", entidadId: sesionId });
    },

    async cerrarTodas(userId: string, motivo: "usuario" | "password" | "admin" = "usuario") {
      const r = await d.prisma.session.updateMany({
        where: { userId, revocadaEn: null },
        data: { revocadaEn: ahora() },
      });
      await d.auditar({ accion: "sesion.cerradas_todas", userId, detalles: { sesiones: r.count, motivo } });
    },

    async listarSesiones(userId: string) {
      const t = ahora();
      const sesiones = await d.prisma.session.findMany({
        where: { userId, revocadaEn: null, expiraEn: { gt: t } },
        orderBy: { ultimaVez: "desc" },
        select: { id: true, createdAt: true, ultimaVez: true, expiraEn: true, revocadaEn: true, userAgent: true },
      });
      return sesiones.filter((s) => estadoSesion(s, t) === "valida");
    },

    /** Respuesta siempre igual, exista o no el correo. */
    async solicitarRecuperacion(emailCrudo: string): Promise<void> {
      const email = normalizarEmail(emailCrudo);
      const user = await d.prisma.user.findFirst({ where: { email, activo: true, deletedAt: null } });
      if (!user?.passwordHash) return;
      const token = generarToken();
      await d.prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usadoEn: null },
        data: { usadoEn: ahora() },
      });
      await d.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiraEn: new Date(ahora().getTime() + RECUPERACION_MINUTOS * 60_000),
        },
      });
      await d.auditar({ accion: "password.recuperacion_solicitada", userId: user.id });
      await d.enviarCorreo({
        para: user.email,
        asunto: "Recupera tu contraseña del panel de Vertex",
        texto:
          `Hola, ${user.nombre}.\n\nPara crear una contraseña nueva entra a este enlace. Vale ${RECUPERACION_MINUTOS} ` +
          `minutos y solo se puede usar una vez:\n\n${d.urlAbsoluta(`/admin/recuperar/${token}`)}\n\n` +
          `Si no lo pediste, ignora este correo; tu contraseña sigue igual.`,
      });
    },

    async tokenRecuperacionValido(token: string): Promise<boolean> {
      const r = await d.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
      return Boolean(r && !r.usadoEn && r.expiraEn > ahora());
    },

    async recuperarContrasena(token: string, password: string): Promise<{ ok: true } | { ok: false; mensaje: string }> {
      const registro = await d.prisma.passwordResetToken.findUnique({
        where: { tokenHash: sha256(token) },
        include: { user: true },
      });
      if (!registro || registro.usadoEn || registro.expiraEn <= ahora() || !registro.user.activo) {
        return { ok: false, mensaje: "El enlace ya no es válido. Pide uno nuevo." };
      }
      const rechazo = revisarContrasena(password, registro.user.email);
      if (rechazo) return { ok: false, mensaje: MENSAJES_RECHAZO[rechazo] };

      // Se marca como usado primero para que dos envíos simultáneos no lo usen dos veces.
      const marcado = await d.prisma.passwordResetToken.updateMany({
        where: { id: registro.id, usadoEn: null },
        data: { usadoEn: ahora() },
      });
      if (marcado.count !== 1) return { ok: false, mensaje: "El enlace ya no es válido. Pide uno nuevo." };

      await d.prisma.user.update({
        where: { id: registro.userId },
        data: { passwordHash: await hashContrasena(password), passwordCambiadaEn: ahora() },
      });
      await d.auditar({ accion: "password.recuperada", userId: registro.userId });
      // Al recuperar se cierran todas las sesiones (13.1).
      const r = await d.prisma.session.updateMany({
        where: { userId: registro.userId, revocadaEn: null },
        data: { revocadaEn: ahora() },
      });
      await d.auditar({
        accion: "sesion.cerradas_todas",
        userId: registro.userId,
        detalles: { sesiones: r.count, motivo: "password" },
      });
      return { ok: true };
    },

    async cambiarContrasena(
      userId: string,
      actual: string,
      nueva: string,
      sesionActualId: string,
    ): Promise<{ ok: true } | { ok: false; mensaje: string }> {
      const user = await d.prisma.user.findUniqueOrThrow({ where: { id: userId } });
      if (!user.passwordHash || !(await verificarContrasena(user.passwordHash, actual))) {
        return { ok: false, mensaje: "La contraseña actual no es correcta." };
      }
      const rechazo = revisarContrasena(nueva, user.email);
      if (rechazo) return { ok: false, mensaje: MENSAJES_RECHAZO[rechazo] };
      await d.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await hashContrasena(nueva), passwordCambiadaEn: ahora() },
      });
      // Las demás sesiones se cierran; la actual sigue abierta.
      await d.prisma.session.updateMany({
        where: { userId, revocadaEn: null, NOT: { id: sesionActualId } },
        data: { revocadaEn: ahora() },
      });
      await d.auditar({ accion: "password.cambiada", userId });
      return { ok: true };
    },

    // ─────────── Invitaciones (no hay registro público) ───────────

    async invitar(
      creadorId: string,
      datos: { email: string; nombre: string; rol: Rol },
    ): Promise<{ ok: true; userId: string; enlace: string } | { ok: false; mensaje: string }> {
      const email = normalizarEmail(datos.email);
      const existente = await d.prisma.user.findUnique({ where: { email } });
      if (existente?.passwordHash) return { ok: false, mensaje: "Ya existe un usuario con ese correo." };

      const slug =
        existente?.slug ??
        (await slugDisponible(slugSimple(datos.nombre) || "autor", async (s) =>
          Boolean(await d.prisma.user.findUnique({ where: { slug: s } })),
        ));
      const user =
        existente ??
        (await d.prisma.user.create({ data: { email, nombre: datos.nombre.trim(), slug, rol: datos.rol } }));
      await d.prisma.invitation.updateMany({ where: { userId: user.id, usadaEn: null }, data: { usadaEn: ahora() } });
      const token = generarToken();
      await d.prisma.invitation.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiraEn: new Date(ahora().getTime() + INVITACION_HORAS * 3600_000),
          creadaPorId: creadorId,
        },
      });
      const enlace = d.urlAbsoluta(`/admin/invitacion/${token}`);
      await d.auditar({ accion: "usuario.invitado", userId: creadorId, entidad: "User", entidadId: user.id, detalles: { rol: datos.rol } });
      await d.enviarCorreo({
        para: email,
        asunto: "Te invitaron al panel de Vertex",
        texto:
          `Hola, ${datos.nombre}.\n\nTe dieron acceso al panel editorial de Vertex. Para crear tu contraseña ` +
          `${requiereSegundoFactor(datos.rol) ? "y activar el doble factor " : ""}entra a este enlace ` +
          `(vale ${INVITACION_HORAS} horas y solo se usa una vez):\n\n${enlace}`,
      });
      return { ok: true, userId: user.id, enlace };
    },

    async leerInvitacion(token: string) {
      const inv = await d.prisma.invitation.findUnique({
        where: { tokenHash: sha256(token) },
        include: { user: { select: { id: true, email: true, nombre: true, rol: true, passwordHash: true } } },
      });
      if (!inv || inv.usadaEn || inv.expiraEn <= ahora() || inv.user.passwordHash) return null;
      return { email: inv.user.email, nombre: inv.user.nombre, rol: inv.user.rol };
    },

    /**
     * Acepta la invitación: guarda la contraseña. Si el rol exige doble factor, regresa un token
     * pendiente para configurarlo; si no, abre la sesión.
     */
    async aceptarInvitacion(entrada: {
      token: string;
      password: string;
      userAgent?: string | null;
      dispositivoToken?: string | null;
    }): Promise<
      | { ok: true; configurar2fa: string }
      | { ok: true; sesion: SesionCreada }
      | { ok: false; mensaje: string }
    > {
      const inv = await d.prisma.invitation.findUnique({
        where: { tokenHash: sha256(entrada.token) },
        include: { user: true },
      });
      if (!inv || inv.usadaEn || inv.expiraEn <= ahora() || inv.user.passwordHash) {
        return { ok: false, mensaje: "La invitación ya no es válida. Pide una nueva al administrador." };
      }
      const rechazo = revisarContrasena(entrada.password, inv.user.email);
      if (rechazo) return { ok: false, mensaje: MENSAJES_RECHAZO[rechazo] };

      const marcada = await d.prisma.invitation.updateMany({
        where: { id: inv.id, usadaEn: null },
        data: { usadaEn: ahora() },
      });
      if (marcada.count !== 1) return { ok: false, mensaje: "La invitación ya no es válida." };

      const user = await d.prisma.user.update({
        where: { id: inv.userId },
        data: { passwordHash: await hashContrasena(entrada.password), passwordCambiadaEn: ahora(), activo: true },
      });
      await d.auditar({ accion: "usuario.activado", userId: user.id });
      if (requiereSegundoFactor(user.rol)) {
        return { ok: true, configurar2fa: await guardarPendiente({ userId: user.id, configurar: true }) };
      }
      return { ok: true, sesion: await crearSesion(user, entrada) };
    },
  };
}

export type ServicioAuth = ReturnType<typeof crearServicioAuth>;
