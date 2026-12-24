"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { BarChart3, Table2 } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { WhenVisible } from "@/components/when-visible";
import { cn } from "@/lib/utils";

export type ChartTable = {
  /** The first column's name, then one per value. */
  columns: string[];
  rows: { key: string; label: string; values: number[]; href: string }[];
};

type ChartCardProps = {
  title: string;
  subtitle: string;
  /** Read out instead of the drawing: what a glance at it would say. */
  summary: string;
  table: ChartTable;
  /** Shown instead of the chart when there is nothing to draw; false when there is. */
  empty: ReactNode;
  /** The drawing's height in px: its place is kept until it is drawn. */
  height: number;
  className?: string;
  children: ReactNode;
};

/**
 * A chart with its title. "Voir en tableau" shows the same numbers and links as text: bars can't be
 * reached with a keyboard, and a screen reader only gets the summary.
 */
export function ChartCard({ title, subtitle, summary, table, empty, height, className, children }: ChartCardProps) {
  const [asTable, setAsTable] = useState(false);
  const Icon = asTable ? BarChart3 : Table2;
  const toggleLabel = asTable ? "Voir le graphique" : "Voir en tableau";

  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{subtitle}</CardDescription>
        {!empty && (
          <CardAction>
            <Button
              variant="ghost"
              size="icon-sm"
              title={toggleLabel}
              aria-label={`${toggleLabel} : ${title}`}
              onClick={() => setAsTable(!asTable)}
            >
              <Icon aria-hidden="true" />
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {empty ||
          (asTable ? (
            <DataTable {...table} />
          ) : (
            <div role="img" aria-label={summary}>
              <WhenVisible height={height}>{children}</WhenVisible>
            </div>
          ))}
      </CardContent>
    </Card>
  );
}

function DataTable({ columns, rows }: ChartTable) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {columns.map((column, index) => (
            <TableHead key={column} className={cn(index === 0 ? "pl-0" : "text-right")}>
              {column}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ key, label, values, href }) => (
          <TableRow key={key}>
            <TableCell className="pl-0 whitespace-normal">
              {values.some((value) => value > 0) ? (
                <Link href={href} className="text-primary hover:underline">
                  <BidiText>{label}</BidiText>
                </Link>
              ) : (
                <BidiText>{label}</BidiText>
              )}
            </TableCell>
            {values.map((value, index) => (
              <TableCell key={columns[index + 1]} className="text-right tabular-nums">
                {value.toLocaleString("fr-FR")}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
