
import * as recommendationService from "./recommendation.service.js";
import { successResponse } from "../../shared/utils/response.js";
import { productInputSchema } from "../../shared/validation/productInput.js";

export const getRecommendation = async (req, res, next) => {
  try {
    const product = productInputSchema.parse(req.body);
    const lang = req.body?.lang === "en" ? "en" : "ar";
    console.log(
      "BODY LANG:",
      req.body?.lang,
      "| PARSED LANG:",
      lang,
      "| PRODUCT:",
      product?.productId,
    );

    const recommendation = await recommendationService.getRecommendation(
      req.localUser._id,
      product,
      lang,
    );

    return successResponse(
      res,
      200,
      "Recommendation generated",
      recommendation,
    );
  } catch (err) {
    next(err);
  }
};