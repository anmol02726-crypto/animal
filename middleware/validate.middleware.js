/**
 * filename: middleware/validate.middleware.js
 * purpose: Joi-based request body validation for Express routes.
 * key exports: validateBody
 * author: RESQ Backend Team
 */

const Joi = require("joi");
const { error } = require("../utils/response");

/**
 * Create middleware that validates req.body against a Joi schema.
 * @param {Joi.Schema} schema
 */
const validateBody = (schema) => (req, res, next) => {
  const { error: validationError, value } = schema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (validationError) {
    const details = validationError.details.map((d) => ({
      field: d.path.join("."),
      message: d.message,
    }));
    return error(res, "Validation failed", 422, details);
  }

  req.body = value;
  return next();
};

module.exports = {
  validateBody,
  Joi,
};

