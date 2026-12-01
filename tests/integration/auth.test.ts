import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { crearServicioAuth, ERROR_GENERICO_LOGIN } from "@/server/auth/servicio";
import { codigoTotpActual } from "@/server/auth/totp";
import { KvMemoria } from "@/server/kv";
import { sha256 } from "@/server/crypto/tokens";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

const CLAVE = "ab".repeat(32);
const PW = "cocodrilo azul bebe pozol";

describe.skipIf(!hayBase)("acceso al panel (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);
  let correos: Array<{ para: string; asunto: string; texto: string }>;
  let auditoria: string[];
  let reloj: number;
  let kv: KvMemoria;

  function servicio() {
    return crearServicioAuth({
      prisma,
      kv,
      claveCifrado: CLAVE,
      enviarCorreo: async (c) => {
        correos.push(c);
        return true;
      },
      urlAbsoluta: (r) => `https://noticias.test${r}`,
      auditar: async (e) => {
        auditoria.push(e.accion);
      },
      ahora: () => new Date(reloj),
    });
  }

  const tokenDe = (enlace: string) => enlace.split("/").pop()!;

  beforeEach(async () => {
    await vaciar(prisma);
    correos = [];
    auditoria = [];
    reloj = Date.UTC(2026, 10, 30, 18, 0, 0);
    kv = new KvMemoria(() => reloj);
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function adminConDobleFactor() {
    const auth = servicio();
    const creador = await prisma.user.create({ data: { email: "root@x.test", nombre: "Root", slug: "root", rol: "ADMIN" } });
    const inv = await auth.invitar(creador.id, { email: "Ana@Ejemplo.MX", nombre: "Ana López", rol: "ADMIN" });
    if (!inv.ok) throw new Error(inv.mensaje);
    const aceptada = await auth.aceptarInvitacion({ token: tokenDe(inv.enlace), password: PW });
    if (!aceptada.ok || !("configurar2fa" in aceptada)) throw new Error("debía pedir 2FA");
    const propuesta = await auth.proponerSecretoTotp(aceptada.configurar2fa);
    const activado = await auth.activarSegundoFactor({
      tokenPendiente: aceptada.configurar2fa,
      codigo: codigoTotpActual(propuesta!.secreto, reloj),
    });
    if (!activado.ok) throw new Error(activado.mensaje);
    return { auth, secreto: propuesta!.secreto, codigos: activado.codigos, primera: activado.sesion };
  }

  it("invitación → contraseña → doble factor obligatorio → sesión", async () => {
    const { auth, codigos, primera } = await adminConDobleFactor();
    expect(codigos).toHaveLength(10);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: "ana@ejemplo.mx" } });
    expect(user.slug).toBe("ana-lopez");
    expect(user.passwordHash?.startsWith("$argon2id$")).toBe(true);
    expect(user.totpSecret?.startsWith("v1.")).toBe(true); // cifrado, no en claro
    expect(await prisma.recoveryCode.count({ where: { userId: user.id } })).toBe(10);
    expect((await auth.obtenerSesion(primera.token))?.usuario.id).toBe(user.id);
    // la sesión guarda solo el hash del token
    expect(await prisma.session.count({ where: { tokenHash: primera.token } })).toBe(0);
    expect(await prisma.session.count({ where: { tokenHash: sha256(primera.token) } })).toBe(1);
  });

  it("la invitación es de un solo uso", async () => {
    const auth = servicio();
    const creador = await prisma.user.create({ data: { email: "root@x.test", nombre: "Root", slug: "root", rol: "ADMIN" } });
    const inv = await auth.invitar(creador.id, { email: "r@x.test", nombre: "Redactora", rol: "REDACTOR" });
    if (!inv.ok) throw new Error();
    const primera = await auth.aceptarInvitacion({ token: tokenDe(inv.enlace), password: PW });
    expect(primera.ok && "sesion" in primera).toBe(true); // REDACTOR no exige 2FA
    expect((await auth.aceptarInvitacion({ token: tokenDe(inv.enlace), password: PW })).ok).toBe(false);
  });

  it("login con doble factor; un código no se puede reutilizar", async () => {
    const { auth, secreto } = await adminConDobleFactor();
    const paso1 = await auth.iniciarSesion({ email: "ana@ejemplo.mx", password: PW });
    expect(paso1.tipo).toBe("segundo_factor");
    if (paso1.tipo !== "segundo_factor") return;
    reloj += 31_000; // el código de la activación ya se usó; se pide uno nuevo
    const codigo = codigoTotpActual(secreto, reloj);
    const ok = await auth.verificarSegundoFactor({ tokenPendiente: paso1.tokenPendiente, codigo });
    expect(ok.ok).toBe(true);

    const otra = await auth.iniciarSesion({ email: "ana@ejemplo.mx", password: PW });
    if (otra.tipo !== "segundo_factor") throw new Error();
    const repetido = await auth.verificarSegundoFactor({ tokenPendiente: otra.tokenPendiente, codigo });
    expect(repetido.ok).toBe(false);
  });

  it("código de recuperación de un solo uso", async () => {
    const { auth, codigos } = await adminConDobleFactor();
    for (const intento of [true, false]) {
      const p = await auth.iniciarSesion({ email: "ana@ejemplo.mx", password: PW });
      if (p.tipo !== "segundo_factor") throw new Error();
      const r = await auth.verificarSegundoFactor({ tokenPendiente: p.tokenPendiente, codigo: codigos[0]! });
      expect(r.ok).toBe(intento);
    }
  });

  it("error genérico y bloqueo tras 5 intentos, exista o no el correo", async () => {
    await adminConDobleFactor();
    const auth = servicio();
    for (let i = 0; i < 5; i++) {
      const r = await auth.iniciarSesion({ email: "ana@ejemplo.mx", password: "mala contraseña xx" });
      expect(r).toEqual({ tipo: "error", mensaje: ERROR_GENERICO_LOGIN });
    }
    // con la contraseña correcta sigue bloqueada
    expect((await auth.iniciarSesion({ email: "ana@ejemplo.mx", password: PW })).tipo).toBe("error");
    expect(auditoria).toContain("sesion.bloqueo");
    // correo inexistente: mismo mensaje
    expect(await auth.iniciarSesion({ email: "nadie@x.test", password: PW })).toEqual({
      tipo: "error",
      mensaje: ERROR_GENERICO_LOGIN,
    });
    reloj += 15 * 60_000 + 1000;
    expect((await auth.iniciarSesion({ email: "ana@ejemplo.mx", password: PW })).tipo).toBe("segundo_factor");
  });

  it("sesión: cierre por inactividad y 'cerrar todas'", async () => {
    const { auth, primera } = await adminConDobleFactor();
    reloj += 8 * 3600_000 + 1;
    expect(await auth.obtenerSesion(primera.token)).toBeNull();

    const user = await prisma.user.findUniqueOrThrow({ where: { email: "ana@ejemplo.mx" } });
    const s2 = await auth.crearSesion(user, {});
    expect(await auth.obtenerSesion(s2.token)).not.toBeNull();
    await auth.cerrarTodas(user.id);
    expect(await auth.obtenerSesion(s2.token)).toBeNull();
  });

  it("aviso por correo al entrar desde un dispositivo nuevo", async () => {
    const { auth, primera } = await adminConDobleFactor();
    const user = await prisma.user.findUniqueOrThrow({ where: { email: "ana@ejemplo.mx" } });
    correos = [];
    await auth.crearSesion(user, { dispositivoToken: primera.dispositivoToken });
    expect(correos).toHaveLength(0);
    await auth.crearSesion(user, { dispositivoToken: null, userAgent: "Firefox" });
    expect(correos.map((c) => c.asunto)).toEqual(["Nuevo inicio de sesión en el panel de Vertex"]);
  });

  it("recuperar contraseña: enlace de 30 min, un solo uso, cierra sesiones", async () => {
    const { auth, primera } = await adminConDobleFactor();
    await auth.solicitarRecuperacion("ana@ejemplo.mx");
    await auth.solicitarRecuperacion("nadie@x.test"); // no falla ni avisa
    expect(correos.filter((c) => c.asunto.startsWith("Recupera"))).toHaveLength(1);
    const enlace = correos.at(-1)!.texto.match(/https:\/\/\S+/)![0];
    const token = tokenDe(enlace);

    expect((await auth.recuperarContrasena(token, "corta")).ok).toBe(false);
    expect(await auth.recuperarContrasena(token, "nueva frase muy segura 77")).toEqual({ ok: true });
    expect(await auth.obtenerSesion(primera.token)).toBeNull();
    expect((await auth.recuperarContrasena(token, "otra frase muy segura 88")).ok).toBe(false);

    await auth.solicitarRecuperacion("ana@ejemplo.mx");
    const t2 = tokenDe(correos.at(-1)!.texto.match(/https:\/\/\S+/)![0]);
    reloj += 31 * 60_000;
    expect((await auth.recuperarContrasena(t2, "otra frase muy segura 88")).ok).toBe(false);
  });
});
