import { Garment } from "@/types/garment";

export interface Exhibition {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  curator?: string;
  curatorNote?: string;
  narrative?: string; // Extended narrative/story
  startDate?: string;
  endDate?: string;
  garmentIds: string[];
  imageUrl?: string;
  featured?: boolean;
  theme?: string;
  tags?: string[];
}

// Real exhibitions go here once curated. The placeholder shows (invented
// curators and garment IDs) were removed on 2026-12-13; until then the page
// says more are coming.
export const sampleExhibitions: Exhibition[] = [];
