import AppBox from "@components/AppBox";
import TokenLogo from "@components/TokenLogo";
import { useContractUrl } from "@hooks";

interface Props {
	/** Address of the token, its logo links to the explorer. */
	token: string;
	symbol: string;
	/** Text next to the logo, e.g. "1.5 WBTC". */
	children: React.ReactNode;
}

/** First cell of auction/bid tables: token logo with an amount. Desktop hangs it into the row padding, mobile puts it in a box. */
export default function TokenAmountCell({ token, symbol, children }: Props) {
	const url = useContractUrl(token);

	const openExplorer = (e: any) => {
		e.preventDefault();
		window.open(url, "_blank");
	};

	return (
		<>
			{/* desktop view */}
			<div className="max-md:hidden flex flex-row items-center -ml-12">
				<span className="mr-4 cursor-pointer" onClick={openExplorer}>
					<TokenLogo currency={symbol} />
				</span>
				<span className="text-md text-text-primary">{children}</span>
			</div>

			{/* mobile view */}
			<AppBox className="md:hidden flex flex-row items-center mb-5">
				<div className="mr-4 cursor-pointer" onClick={openExplorer}>
					<TokenLogo currency={symbol} />
				</div>
				<div className="text-md text-text-primary">{children}</div>
			</AppBox>
		</>
	);
}
