import assert from "node:assert/strict";
import test from "node:test";
import { CreateDepositBody } from "@workspace/api-zod";
import { isDepositNetworkConfigured, isValidDepositAmount } from "./deposit-validation";

const validDeposit = {
  type: "national",
  bookmaker: "1xbet",
  operator: "tmoney",
  oneXbetAccountId: "123456789",
  amount: 500,
  screenshotUrl: "/api/uploads/payment.jpg",
  country: "Togo",
} as const;

test("accepts a Togo manual deposit with bookmaker and screenshot proof", () => {
  assert.equal(CreateDepositBody.safeParse(validDeposit).success, true);
});

test("requires a payment screenshot", () => {
  const { screenshotUrl: _screenshotUrl, ...withoutScreenshot } = validDeposit;
  assert.equal(CreateDepositBody.safeParse(withoutScreenshot).success, false);
});

test("only accepts supported bookmakers and the configured amount range", () => {
  assert.equal(CreateDepositBody.safeParse({ ...validDeposit, bookmaker: "other" }).success, false);
  assert.equal(CreateDepositBody.safeParse({ ...validDeposit, bookmaker: "melbet" }).success, false);
  assert.equal(CreateDepositBody.safeParse({ ...validDeposit, amount: 499 }).success, false);
  assert.equal(CreateDepositBody.safeParse({ ...validDeposit, amount: 500001 }).success, false);
  assert.equal(isValidDepositAmount(500), true);
  assert.equal(isValidDepositAmount(500000), true);
  assert.equal(isValidDepositAmount(499), false);
  assert.equal(isValidDepositAmount(500.5), false);
});

test("accepts only T-Money and Flooz/Moov deposit networks", () => {
  assert.equal(CreateDepositBody.safeParse({ ...validDeposit, operator: "tmoney" }).success, true);
  assert.equal(CreateDepositBody.safeParse({ ...validDeposit, operator: "moov_money" }).success, true);
  assert.equal(CreateDepositBody.safeParse({ ...validDeposit, operator: "other" }).success, false);
  assert.equal(CreateDepositBody.safeParse({ ...validDeposit, operator: "mixx_by_yas" }).success, false);
});

test("only enables Moov/Flooz after its mobile-money details are configured", () => {
  assert.equal(isDepositNetworkConfigured("tmoney", null), true);
  assert.equal(isDepositNetworkConfigured("moov_money", null), false);
  assert.equal(isDepositNetworkConfigured("moov_money", { moovMoneyEnabled: true }), false);
  assert.equal(isDepositNetworkConfigured("moov_money", { moovMoneyEnabled: true, moovMoneyNumber: "90 00 00 00" }), true);
  assert.equal(isDepositNetworkConfigured("moov_money", { moovMoneyEnabled: true, moovMoneyUssdCode: "*145*1*AMOUNT#" }), true);
});
