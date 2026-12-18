import { ReactNode } from "react";

interface RowProps {
	label: ReactNode;
	/** Highlights the value, for the figure a block is about. */
	strong?: boolean;
	className?: string;
	children?: ReactNode;
}

/** One "label ..... value" line. */
export function KeyValueRow({ label, strong, className = "", children }: RowProps) {
	return (
		<div className={`flex items-baseline justify-between gap-4 ${className}`}>
			<div className="text-text-secondary">{label}</div>
			<div className={`text-right ${strong ? "font-bold text-text-primary" : "font-medium text-text-primary"}`}>{children}</div>
		</div>
	);
}

interface ListProps {
	/** Draw a thin line between rows. */
	divided?: boolean;
	className?: string;
	children?: ReactNode;
}

/** Vertical list of KeyValueRow. */
export function KeyValueList({ divided, className = "", children }: ListProps) {
	return <div className={`flex flex-col ${divided ? "divide-y divide-card-input-border [&>*]:py-2" : "gap-2"} ${className}`}>{children}</div>;
}

interface StatProps {
	label: ReactNode;
	hint?: ReactNode;
	className?: string;
	children?: ReactNode;
}

/** A single figure with its label above, for headline numbers. Lay several out with `StatGrid`. */
export function Stat({ label, hint, className = "", children }: StatProps) {
	return (
		<div className={`flex flex-col gap-1 ${className}`}>
			<div className="text-sm text-text-secondary">{label}</div>
			<div className="text-xl font-bold text-text-primary">{children}</div>
			{hint && <div className="text-xs text-text-secondary">{hint}</div>}
		</div>
	);
}

/** Responsive grid for Stat. `cols` is the column count from `md` up; below it stacks into two columns. */
export function StatGrid({ cols = 4, className = "", children }: { cols?: 2 | 3 | 4; className?: string; children?: ReactNode }) {
	const md = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4" }[cols];
	return <div className={`grid grid-cols-2 gap-4 ${md} ${className}`}>{children}</div>;
}
