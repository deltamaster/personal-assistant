import type { InsightRecord, InsightStatus } from "../../functions/www-insights/insight-record.js";

export type { InsightRecord, InsightStatus };

export type Insight = InsightRecord;

export type InsightInput = {
  slug?: string;
  title_zh?: string;
  title_en?: string;
  body_zh?: string;
  body_en?: string;
  tags?: string[] | string;
  status?: InsightStatus | string;
};
