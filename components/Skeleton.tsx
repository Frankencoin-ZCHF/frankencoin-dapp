interface Props {
	className?: string;
}

/** Placeholder block while data loads. Give it the size of the content it stands in for. */
export default function Skeleton({ className = "h-5 w-24" }: Props) {
	return <div aria-hidden className={`animate-pulse rounded-lg bg-card-content-primary ${className}`} />;
}
