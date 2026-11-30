import { jest } from "@jest/globals";

const watchService = {
  getActiveWatchesBatch: jest.fn(),
  recordPriceCheck: jest.fn(),
  registerCheckFailure: jest.fn(),
  deactivateWatch: jest.fn(),
};
const historyService = { logPriceReading: jest.fn() };
const notificationService = { createTargetHitNotification: jest.fn() };
const getProductDetails = jest.fn();
const sendPushNotification = jest.fn();
const User = { findById: jest.fn() };

jest.unstable_mockModule("node-cron", () => ({
  default: { schedule: jest.fn() },
}));
jest.unstable_mockModule("../watch.service.js", () => watchService);
jest.unstable_mockModule("../../history/history.service.js", () => historyService);
jest.unstable_mockModule("../../notification/notification.service.js", () => notificationService);
jest.unstable_mockModule("../../../shared/services/serpapi.service.js", () => ({ getProductDetails }));
jest.unstable_mockModule("../../../shared/services/push.service.js", () => ({ sendPushNotification }));
jest.unstable_mockModule("../../../models/User.js", () => ({ default: User }));

const { runWatchCron } = await import("../watch.cron.js");

const watch = {
  _id: { toString: () => "w1" },
  productId: "p1",
  productToken: "t1",
  productName: "iPhone 15",
};

const stores = [
  { name: "Noon", extracted_price: 3500, price: "3,500 SAR" },
  { name: "Jarir", extracted_price: 3200, price: "3,200 SAR" },
];

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
  watchService.getActiveWatchesBatch.mockResolvedValue([watch]);
  watchService.registerCheckFailure.mockResolvedValue({ failures: 1, deactivated: false });
});

describe("watch.cron - runWatchCron", () => {
  test("UT09: records the cheapest store price among offers", async () => {
    getProductDetails.mockResolvedValue({ product_results: { stores } });
    watchService.recordPriceCheck.mockResolvedValue({ targetHit: false });
    await runWatchCron();
    expect(watchService.recordPriceCheck).toHaveBeenCalledWith(watch._id, 3200, "Jarir");
    expect(historyService.logPriceReading).toHaveBeenCalledWith(watch._id, 3200, "Jarir");
  });

  test("UT10: no notification when target is not hit", async () => {
    getProductDetails.mockResolvedValue({ product_results: { stores } });
    watchService.recordPriceCheck.mockResolvedValue({ targetHit: false });
    await runWatchCron();
    expect(notificationService.createTargetHitNotification).not.toHaveBeenCalled();
    expect(sendPushNotification).not.toHaveBeenCalled();
  });

  test("UT11: in-app notification and push sent when target is hit", async () => {
    getProductDetails.mockResolvedValue({ product_results: { stores } });
    watchService.recordPriceCheck.mockResolvedValue({ targetHit: true });
    User.findById.mockResolvedValue({
      preferences: { pushNotificationsEnabled: true },
      pushToken: "ExponentPushToken[xxxx]",
    });
    await runWatchCron();
    expect(notificationService.createTargetHitNotification).toHaveBeenCalled();
    expect(sendPushNotification).toHaveBeenCalledTimes(1);
  });

  test("UT12: in-app notification saved even when push is disabled", async () => {
    getProductDetails.mockResolvedValue({ product_results: { stores } });
    watchService.recordPriceCheck.mockResolvedValue({ targetHit: true });
    User.findById.mockResolvedValue({
      preferences: { pushNotificationsEnabled: false },
      pushToken: "ExponentPushToken[xxxx]",
    });
    await runWatchCron();
    expect(notificationService.createTargetHitNotification).toHaveBeenCalled();
    expect(sendPushNotification).not.toHaveBeenCalled();
  });

  test("UT13: empty store list is registered as a failure", async () => {
    getProductDetails.mockResolvedValue({ product_results: { stores: [] } });
    await runWatchCron();
    expect(watchService.registerCheckFailure).toHaveBeenCalledWith(watch._id);
    expect(watchService.recordPriceCheck).not.toHaveBeenCalled();
  });

  test("UT14: expired product token (410) deactivates the watch immediately", async () => {
    const err = new Error("Gone");
    err.statusCode = 410;
    getProductDetails.mockRejectedValue(err);
    await runWatchCron();
    expect(watchService.deactivateWatch).toHaveBeenCalledWith(watch._id);
    expect(watchService.registerCheckFailure).not.toHaveBeenCalled();
  });

  test("UT15: a generic API error is registered as a failure and does not crash the run", async () => {
    getProductDetails.mockRejectedValue(new Error("Network error"));
    await expect(runWatchCron()).resolves.toBeUndefined();
    expect(watchService.registerCheckFailure).toHaveBeenCalledWith(watch._id);
  });
});

