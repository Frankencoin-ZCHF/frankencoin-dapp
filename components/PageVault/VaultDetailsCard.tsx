import AppCard from "@components/AppCard";
import { KeyValueList, KeyValueRow } from "@components/KeyValue";
import AppLink from "@components/AppLink";
import { ContractUrl, formatCurrency, FormatType } from "@utils";
import { Address, formatUnits } from "viem";
import { SupportedChain } from "@frankencoin/zchf";

interface Props {
	chain: SupportedChain;
	vault: Address;
	isUnwrap: boolean;
	amount: bigint;
	preview: bigint;
	svZchfBalance: bigint;
	svZchfValue: bigint;
	exchangeRate: bigint;
}

export default function VaultDetailsCard({ chain, vault, isUnwrap, amount, preview, svZchfBalance, svZchfValue, exchangeRate }: Props) {
	return (
		<AppCard title="Outcome">
			<KeyValueList className="p-4">
				<KeyValueRow label={`Your svZCHF balance on ${chain.name}`}>
					{formatCurrency(formatUnits(svZchfBalance, 18))} svZCHF
				</KeyValueRow>
				<KeyValueRow label="Currently worth">{formatCurrency(formatUnits(svZchfValue, 18))} ZCHF</KeyValueRow>
				<KeyValueRow label="Exchange rate">
					1 svZCHF = {formatCurrency(formatUnits(exchangeRate, 18), 4, 4, FormatType.us)} ZCHF
				</KeyValueRow>

				<hr className="border-card-input-border border-dashed" />

				<KeyValueRow label="You send">
					{formatCurrency(formatUnits(amount, 18))} {isUnwrap ? "svZCHF" : "ZCHF"}
				</KeyValueRow>
				<KeyValueRow label="You receive" strong>
					{formatCurrency(formatUnits(preview, 18))} {isUnwrap ? "ZCHF" : "svZCHF"}
				</KeyValueRow>

				<div className="flex mt-6">
					<AppLink className="mx-auto" label="View vault contract" href={ContractUrl(vault, chain)} external={true} />
				</div>
			</KeyValueList>
		</AppCard>
	);
}
