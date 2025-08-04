export enum Category {
  INVOICE = "Invoices",
  RECEIPT = "Receipts",
  LETTER = "Letters",
  FORM = "Forms",
  OTHER = "Other Documents",
}

export interface SegmentedFile {
  id: string;
  originalName: string;
  newName: string;
  category: Category;
  dataUrl: string;
}

export type CategoryCounters = {
  [key in Category]: number;
};