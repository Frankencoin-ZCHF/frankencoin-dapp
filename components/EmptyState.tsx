import { ReactNode } from "react";

interface Props {
	title: string;
	hint?: ReactNode;
	action?: ReactNode;
	className?: string;
}

/** Centered "nothing here" block for pages and cards. Lists inside tables use the table's own empty row. */
export default function EmptyState({ title, hint, action, className = "" }: Props) {
	return (
		<div className={`flex flex-col items-center gap-2 py-10 text-center ${className}`}>
			<div className="text-lg font-bold text-text-primary">{title}</div>
			{hint && <div className="text-sm text-text-secondary max-w-md">{hint}</div>}
			{action && <div className="mt-2">{action}</div>}
		</div>
	);
}
