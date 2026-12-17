import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return { format: "module", source: "export default {};", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { LoginScreen } = await import("../src/app/login/login-screen");

test("renderiza tela de login institucional RepactuaGov no padrão CoteGov", () => {
  const html = renderToStaticMarkup(<LoginScreen />);
  assert.match(html, /RepactuaGov/);
  assert.match(html, /Acesso ao painel/);
  assert.match(html, /Ambiente seguro/);
  assert.match(html, /Conformidade com a NLLC/);
  assert.match(html, /type="email"/);
  assert.match(html, /type="password"/);
  assert.match(html, /Manter conectado neste dispositivo/);
  assert.match(html, /Entrar no sistema/);
});

test("exibe aviso inicial quando informado", () => {
  const html = renderToStaticMarkup(<LoginScreen initialNotice="Sessão expirada." />);
  assert.match(html, /role="alert"/);
  assert.match(html, /Sessão expirada\./);
});
