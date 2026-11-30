import { jest } from "@jest/globals";

// ---- Mocks (قبل الـ import الفعلي) ----
const mockWatchModel = {
  create: jest.fn(),
  find: jest.fn(),
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  findOneAndDelete: jest.fn(),
};

jest.unstable_mockModule("../watch.model.js", () => ({
  default: mockWatchModel,
}));

const watchService = await import("../watch.service.js");

const makeWatch = (overrides = {}) => ({
  _id: "w1",
  targetPrice: 1000,
  consecutiveFailures: 0,
  isActive: true,
  save: jest.fn().mockResolvedValue(undefined),
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("watch.service - createWatch", () => {
  test("UT01: sets expiry date 30 days from creation", async () => {
    mockWatchModel.create.mockImplementation(async (doc) => doc);
    const before = Date.now();
    const result = await watchService.createWatch("u1", { productId: "p1" });
    const diffDays = (result.expiresAt.getTime() - before) / (24 * 60 * 60 * 1000);
    expect(diffDays).toBeGreaterThan(29.99);
    expect(diffDays).toBeLessThan(30.01);
  });
});

describe("watch.service - recordPriceCheck", () => {
  test("UT02: target hit when price is lower than target", async () => {
    const watch = makeWatch();
    mockWatchModel.findById.mockResolvedValue(watch);
    const { targetHit } = await watchService.recordPriceCheck("w1", 900, "Jarir");
    expect(targetHit).toBe(true);
    expect(watch.isActive).toBe(false);
    expect(watch.notifiedAt).toBeInstanceOf(Date);
  });

  test("UT03: target hit when price equals target", async () => {
    const watch = makeWatch();
    mockWatchModel.findById.mockResolvedValue(watch);
    const { targetHit } = await watchService.recordPriceCheck("w1", 1000, "Extra");
    expect(targetHit).toBe(true);
  });

  test("UT04: no target hit when price is above target", async () => {
    const watch = makeWatch();
    mockWatchModel.findById.mockResolvedValue(watch);
    const { targetHit } = await watchService.recordPriceCheck("w1", 1100, "Noon");
    expect(targetHit).toBe(false);
    expect(watch.isActive).toBe(true);
  });

  test("UT05: successful check resets consecutive failures", async () => {
    const watch = makeWatch({ consecutiveFailures: 2 });
    mockWatchModel.findById.mockResolvedValue(watch);
    await watchService.recordPriceCheck("w1", 1100, "Noon");
    expect(watch.consecutiveFailures).toBe(0);
  });
});

describe("watch.service - registerCheckFailure", () => {
  test("UT06: first failure increments counter without deactivating", async () => {
    const watch = makeWatch();
    mockWatchModel.findById.mockResolvedValue(watch);
    const result = await watchService.registerCheckFailure("w1");
    expect(result).toEqual({ failures: 1, deactivated: false });
    expect(watch.isActive).toBe(true);
  });

  test("UT07: third consecutive failure deactivates the watch", async () => {
    const watch = makeWatch({ consecutiveFailures: 2 });
    mockWatchModel.findById.mockResolvedValue(watch);
    const result = await watchService.registerCheckFailure("w1");
    expect(result).toEqual({ failures: 3, deactivated: true });
    expect(watch.isActive).toBe(false);
  });
});

describe("watch.service - getActiveWatchesBatch", () => {
  test("UT08: queries only active and non-expired watches", async () => {
    mockWatchModel.find.mockResolvedValue([]);
    await watchService.getActiveWatchesBatch();
    const query = mockWatchModel.find.mock.calls[0][0];
    expect(query.isActive).toBe(true);
    expect(query.expiresAt.$gt).toBeInstanceOf(Date);
  });
});
