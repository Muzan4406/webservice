import assert from "node:assert/strict";
import { test } from "node:test";
import { CreateCouponBody } from "@workspace/api-zod";

test("coupon creation accepts every category exposed by the admin screen", () => {
  for (const type of ["daily", "vip", "validated", "montante"] as const) {
    const result = CreateCouponBody.safeParse({ type, title: "Coupon de test" });
    assert.equal(result.success, true, `expected ${type} coupon to pass validation`);
  }
});
