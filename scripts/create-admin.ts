import { getAuth } from "../src/server/auth";

const { INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD } = process.env;
if (!INITIAL_ADMIN_EMAIL || !INITIAL_ADMIN_PASSWORD) {
  throw new Error("Informe INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD no ambiente.");
}
if (INITIAL_ADMIN_PASSWORD.length < 12 || INITIAL_ADMIN_PASSWORD.length > 128) {
  throw new Error("A senha deve ter entre 12 e 128 caracteres.");
}

await getAuth().api.createUser({
  body: { email: INITIAL_ADMIN_EMAIL, password: INITIAL_ADMIN_PASSWORD, name: "Administrador", role: "admin" },
});
console.log("Administrador inicial criado.");
