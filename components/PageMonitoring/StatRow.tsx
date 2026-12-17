interface Props {
	label: string;
	children: React.ReactNode;
	// paints label and value in the warning color
	warning?: boolean;
}

export default function StatRow({ label, children, warning }: Props) {
	return (
		<div className="flex justify-between items-center py-0.5">
			<span className={`${warning ? "text-amber-500" : "text-text-secondary"} text-sm`}>{label}</span>
			<div className={`${warning ? "text-amber-500" : "text-text-primary"} text-sm font-medium text-right`}>{children}</div>
		</div>
	);
}
