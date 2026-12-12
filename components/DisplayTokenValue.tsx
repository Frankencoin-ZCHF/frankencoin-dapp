import dynamic from "next/dynamic";
import Link from "next/link";
import { ReactNode } from "react";
const TokenLogo = dynamic(() => import("./TokenLogo"), { ssr: false });

interface Props {
	symbol: string;
	url: string; // opened by clicking the logo
	amount: ReactNode;
	value: ReactNode;
	valueClassName?: string; // for a second line which is not merely the value of the first
	className?: string;
}

// a token logo next to an amount, with a second line underneath
export default function DisplayTokenValue({
	symbol,
	url,
	amount,
	value,
	valueClassName = "text-text-subheader text-sm font-normal",
	className,
}: Props) {
	const openExplorer = (e: any) => {
		e.preventDefault();
		window.open(url, "_blank");
	};

	return (
		<div className={`md:-ml-12 flex items-center ${className}`}>
			<Link href={url} onClick={openExplorer}>
				<div className="mr-4 cursor-pointer">
					<TokenLogo currency={symbol} />
				</div>
			</Link>

			<div className="flex flex-col">
				<span className="text-left">{amount}</span>
				<span className={`text-left ${valueClassName}`}>{value}</span>
			</div>
		</div>
	);
}
