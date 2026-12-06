export class ValidationError extends Error {
  constructor(readonly builder: string, readonly field: string, message: string) {
    super(`[${builder}] ${field}: ${message}`);
    this.name = 'ValidationError';
  }
}

export function assertStringLength(builder: string, field: string, value: string, min: number, max: number): void {
  if (value.length < min || value.length > max) {
    throw new ValidationError(builder, field, `expected length between ${min} and ${max}, got ${value.length}`);
  }
}

export function assertRange(builder: string, field: string, value: number, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ValidationError(builder, field, `expected integer between ${min} and ${max}, got ${value}`);
  }
}

export function assertDefined<T>(builder: string, field: string, value: T | null | undefined): T {
  if (value === undefined || value === null) {
    throw new ValidationError(builder, field, 'is required');
  }
  return value;
}

export function assertSelectMenuConstraints(
  builder: string,
  data: { customId?: string; placeholder?: string; minValues?: number; maxValues?: number },
): string {
  const customId = assertDefined(builder, 'custom_id', data.customId);
  assertStringLength(builder, 'custom_id', customId, 1, 100);
  if (data.placeholder) assertStringLength(builder, 'placeholder', data.placeholder, 1, 150);
  if (data.minValues !== undefined) assertRange(builder, 'min_values', data.minValues, 0, 25);
  if (data.maxValues !== undefined) assertRange(builder, 'max_values', data.maxValues, 1, 25);
  if (data.minValues !== undefined && data.maxValues !== undefined && data.minValues > data.maxValues) {
    throw new ValidationError(builder, 'min_values', 'cannot exceed max_values');
  }
  return customId;
}
