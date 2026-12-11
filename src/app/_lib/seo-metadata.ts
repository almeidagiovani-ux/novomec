import type { Metadata } from "next";

export const privatePageMetadata: Metadata = {
  robots: { index: false, follow: false },
};

export const publicListingMetadata: Metadata = {
  robots: { index: false, follow: true },
};
