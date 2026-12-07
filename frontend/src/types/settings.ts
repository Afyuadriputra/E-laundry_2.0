export type WeightRoundingMode = 'HALF_UP' | 'CEILING' | 'DOWN';

export interface BusinessSettings {
  id: string;
  business_id: string;
  pickup_enabled: boolean;
  delivery_enabled: boolean;
  default_delivery_fee: number;
  default_completion_hours: number;
  weight_precision: number;
  weight_rounding_mode: WeightRoundingMode | string;
  operating_hours?: Record<string, unknown> | null;
  updated_by?: string | null;
  updated_at?: string;
}

export interface BusinessSettingsUpdate {
  pickup_enabled?: boolean;
  delivery_enabled?: boolean;
  default_delivery_fee?: number;
  default_completion_hours?: number;
  weight_precision?: number;
  weight_rounding_mode?: WeightRoundingMode | string;
  operating_hours?: Record<string, unknown> | null;
}
