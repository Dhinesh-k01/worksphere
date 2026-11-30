import { NextFunction, Request, Response } from 'express';

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const sanitizeValueInPlace = (value: unknown): void => {
  if (Array.isArray(value)) {
    for (const item of value) {
      sanitizeValueInPlace(item);
    }
    return;
  }

  if (isPlainObject(value)) {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete value[key];
      } else {
        sanitizeValueInPlace(value[key]);
      }
    }
  }
};

export const sanitizeInput = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  sanitizeValueInPlace(req.body);
  sanitizeValueInPlace(req.params);
  sanitizeValueInPlace(req.query);
  next();
};
