import { ReactNode } from "react";

interface Props {
	/** Header line of the card. */
	title?: ReactNode;
	subtitle?: ReactNode;
	/** Right of the title, e.g. a button or a toggle. */
	actions?: ReactNode;
	/** Replaces the default padding and layout (`p-4 flex flex-col gap-y-4`). */
	className?: string;
	children?: ReactNode;
}

export default function AppCard({ title, subtitle, actions, className, children }: Props) {
	const hasHeader = title || subtitle || actions;

	return (
		<section className={`bg-card-body-primary rounded-lg shadow-sm ${className ?? "p-4 flex flex-col gap-y-4"}`}>
			{hasHeader && (
				<header className="flex items-start justify-between gap-4">
					<div className="min-w-0">
						{title && <h2 className="text-lg font-bold text-text-primary">{title}</h2>}
						{subtitle && <div className="text-sm text-text-secondary">{subtitle}</div>}
					</div>
					{actions && <div className="shrink-0">{actions}</div>}
				</header>
			)}
			{children}
		</section>
	);
}
