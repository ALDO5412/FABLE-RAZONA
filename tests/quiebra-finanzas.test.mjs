import { test } from "node:test";
import assert from "node:assert/strict";

// Pure function for isolated testing (mirrors src/quiebra-finanzas.ts)
function calcularInteresSimple(input) {
  if (input.synthetic !== true) {
    return { interes: null, total: null, certeza: "[ND]", abstencion: true, motivo: "Solo se aceptan cálculos sintéticos" };
  }
  if (typeof input.capital !== "number" || typeof input.tasaAnual !== "number" || typeof input.dias !== "number" ||
      input.capital <= 0 || input.tasaAnual < 0 || input.dias < 0) {
    return { interes: null, total: null, certeza: "[ND]", abstencion: true };
  }
  const interes = (input.capital * input.tasaAnual * input.dias) / 365;
  return {
    interes: Math.round(interes * 100) / 100,
    total: Math.round((input.capital + interes) * 100) / 100,
    certeza: "[I]",
    abstencion: false,
    formula: "interes = capital * tasaAnual * dias / 365",
  };
}

test("abstención si no es sintético", () => {
  const r = calcularInteresSimple({ capital: 1000, tasaAnual: 0.12, dias: 30 });
  assert.equal(r.abstencion, true);
});

test("abstención con datos faltantes", () => {
  const r = calcularInteresSimple({ synthetic: true, capital: 1000 });
  assert.equal(r.abstencion, true);
  assert.equal(r.certeza, "[ND]");
});

test("cálculo básico sintético", () => {
  const r = calcularInteresSimple({ synthetic: true, capital: 1000, tasaAnual: 0.12, dias: 365 });
  assert.equal(r.abstencion, false);
  assert.equal(r.interes, 120);
  assert.equal(r.total, 1120);
  assert.equal(r.certeza, "[I]");
});
