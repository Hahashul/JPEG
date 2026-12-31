import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanEnrollment, cleanPhone, ENROLLMENT_EXAMPLE, enrollmentLooksUsual, enrollmentOk, suggestEmail } from "../backend/details.ts";

test("enrollment number is cleaned, and an unusual one is still accepted", () => {
  assert.equal(cleanEnrollment(" btxx-25/o.00 00 "), ENROLLMENT_EXAMPLE);
  assert.ok(enrollmentLooksUsual(ENROLLMENT_EXAMPLE) && enrollmentLooksUsual("BTXX2500000"));
  assert.ok(enrollmentOk("123456") && !enrollmentLooksUsual("123456"));
  assert.ok(!enrollmentOk("12345") && !enrollmentOk("A".repeat(21)) && !enrollmentOk("ABC_123"));
});

test("phone becomes 10 digits", () => {
  for (const v of ["00000 00001", "+91 00000-00001", "0 0000000001", "910000000001"]) assert.equal(cleanPhone(v), "0000000001", v);
  assert.equal(cleanPhone("9100000000"), "9100000000");
  assert.equal(cleanPhone("12345"), null);
});

test("email slips get a suggestion, good addresses do not", () => {
  assert.equal(suggestEmail(" A@Gmial.com "), "a@gmail.com");
  assert.equal(suggestEmail("a@gmail.con"), "a@gmail.com");
  for (const v of ["a@gmail.com", "a@yahoo.co.in", "a@ymail.com", "a@college.ac.in", "a@startup.co", "nonsense"]) assert.equal(suggestEmail(v), null, v);
});
