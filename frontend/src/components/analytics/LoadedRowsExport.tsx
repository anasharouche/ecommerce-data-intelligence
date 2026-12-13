import { Download } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { downloadCsv, type CsvColumn } from '@/lib/csv'

interface LoadedRowsExportProps<Row> {
  filename: string
  rows: readonly Row[]
  columns: readonly CsvColumn<Row>[]
}

export function LoadedRowsExport<Row>({
  filename,
  rows,
  columns,
}: LoadedRowsExportProps<Row>) {
  return (
    <Button
      type="button"
      variant="outline"
      disabled={rows.length === 0}
      onClick={() => downloadCsv(filename, rows, columns)}
    >
      <Download aria-hidden="true" />
      Export loaded rows ({rows.length.toLocaleString('en-US')})
    </Button>
  )
}
