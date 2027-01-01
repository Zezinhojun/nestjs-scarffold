import { Schema } from 'mongoose';

import type { Attributes } from '../../domain/product.js';

export interface ProductDocument {
  _id: string;
  name: string;
  price: number;
  category: string;
  description: string | null;
  attributes: Attributes;
}

export const productSchema = new Schema<ProductDocument>(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    category: { type: String, required: true },
    description: { type: String, default: null },
    attributes: { type: Schema.Types.Mixed, required: true },
  },
  // minimize: sem isto o Mongoose não grava `attributes: {}`.
  { versionKey: false, minimize: false },
);

productSchema.index({ category: 1, _id: 1 });
