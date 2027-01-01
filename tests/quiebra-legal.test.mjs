import { test } from "node:test";
import assert from "node:assert/strict";

// Pure function duplicated for isolated testing (mirrors src/quiebra-legal.ts)
function clasificarDeudor(input) {
  if (input.isLegalEntity === undefined && input.isNaturalPerson === undefined) {
    return { tipo: "ND", certeza: "[ND]", abstencion: true, motivo: "Falta indicar si es persona jurídica o persona natural" };
  }
  if (input.isLegalEntity === true) {
    return { tipo: "EMPRESA", certeza: "[V]", abstencion: false };
  }
  if (input.isNaturalPerson === true && input.hasCommercialActivity === true) {
    return { tipo: "EMPRESA", certeza: "[I]", abstencion: false };
  }
  if (input.isNaturalPerson === true && input.hasCommercialActivity === false) {
    return { tipo: "PERSONA", certeza: "[V]", abstencion: false };
  }
  return { tipo: "ND", certeza: "[ND]", abstencion: true };
}

test("abstención cuando faltan datos decisivos", () => {
  const r = clasificarDeudor({});
  assert.equal(r.abstencion, true);
  assert.equal(r.tipo, "ND");
  assert.equal(r.certeza, "[ND]");
});

test("persona jurídica → EMPRESA", () => {
  const r = clasificarDeudor({ isLegalEntity: true });
  assert.equal(r.tipo, "EMPRESA");
  assert.equal(r.abstencion, false);
  assert.equal(r.certeza, "[V]");
});

test("persona natural sin giro → PERSONA", () => {
  const r = clasificarDeudor({ isNaturalPerson: true, hasCommercialActivity: false });
  assert.equal(r.tipo, "PERSONA");
  assert.equal(r.abstencion, false);
});

test("persona natural con giro → EMPRESA (inferido)", () => {
  const r = clasificarDeudor({ isNaturalPerson: true, hasCommercialActivity: true });
  assert.equal(r.tipo, "EMPRESA");
  assert.equal(r.certeza, "[I]");
});
