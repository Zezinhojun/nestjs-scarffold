export type Attributes = Record<string, string | number | boolean>;

export class Product {
  id!: string;
  name!: string;
  /** Em centavos. */
  price!: number;
  category!: string;
  description!: string | null;
  attributes!: Attributes;
}
