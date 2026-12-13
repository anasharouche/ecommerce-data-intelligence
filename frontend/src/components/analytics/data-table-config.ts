import {
  createColumnHelper,
  tableFeatures,
  type CellData,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table'

export const analyticsTableFeatures = tableFeatures({})

export type AnalyticsColumnDef<Row extends RowData> = ColumnDef<
  typeof analyticsTableFeatures,
  Row,
  CellData
>

export function createAnalyticsColumnHelper<Row extends RowData>() {
  return createColumnHelper<typeof analyticsTableFeatures, Row>()
}
