import { useEffect, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { parseUnits } from "viem";
import { normalizeAddress } from "@utils";

import { useRouter as useNavigation } from "next/navigation";
import { auctionState, queryClient, useChallenges, usePosition, usePrices } from "@data";
import { auctionTimes, useNow } from "../../../../data/auction";
import AppCard from "@components/AppCard";
import AppTitle from "@components/AppTitle";
import AppLink from "@components/AppLink";
import ChallengeAuctionPriceChart from "@components/PageMonitoring/ChallengeAuctionPriceChart";
import AuctionBidAction from "@components/PageMonitoring/AuctionBidAction";

export default function ChallengePlaceBid() {
	const [isNavigating, setNavigating] = useState(false);

	const now = useNow();
	const router = useRouter();
	const navigate = useNavigation();

	const addressQuery = normalizeAddress(String(router.query.address ?? ""));
	const indexQuery: string = router.query.index as string;

	const challenges = useChallenges();
	const prices = usePrices();

	const challenge = challenges.find((c) => c.position == addressQuery && String(c.number) == indexQuery);
	const position = usePosition(challenge?.position);

	// the price moves with every second, so it is computed here and not read from the hub
	const auctionPrice: bigint = (challenge && auctionState(challenge, position, Math.floor(now / 1000))?.price) ?? 0n;

	useEffect(() => {
		if (isNavigating) navigate.push("/mypositions");
	}, [isNavigating, navigate]);

	if (!challenge || !position) {
		return (
			<div className="flex flex-col md:max-w-2xl mx-auto">
				<Head>
					<title>Frankencoin - Auction</title>
				</Head>

				<AppTitle
					title="Auction"
					subtitle="Buy collateral in the challenge auction"
					badges={[{ label: "Auction", className: "bg-blue-500/20 text-blue-400" }]}
				/>

				<div className="mt-8">
					<div className="rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30 px-4 py-3 text-sm text-blue-600 dark:text-blue-400">
						This auction could not be found. It may have already ended or the data is still loading.
					</div>
				</div>
			</div>
		);
	}

	const startMs = challenge.start * 1000;
	const durationMs = challenge.duration * 1000;
	const times = auctionTimes(challenge, position);
	const phase1Ms = times ? (times.declineStart - challenge.start) * 1000 : durationMs;
	const phase2Ms = durationMs;

	const priceDigits = 36 - position.collateralDecimals;
	const collateralPriceChf = prices[normalizeAddress(position.collateral)]?.price?.chf;
	const marketPrice = collateralPriceChf ? parseUnits(collateralPriceChf.toFixed(6), priceDigits) : undefined;

	return (
		<div className="flex flex-col md:max-w-2xl mx-auto">
			<Head>
				<title>Frankencoin - Auction</title>
			</Head>

			<AppTitle
				symbol={position.collateralSymbol}
				title={`${position.collateralName} (${position.collateralSymbol})`}
				subtitle="Buy collateral in the challenge auction"
				actions={
					<div className="flex flex-wrap gap-4 text-sm">
						<AppLink label="Owner" href={`/mypositions?address=${position.owner}`} external={false} />
						<AppLink label="Reference" href={`/monitoring/${position.position}`} external={false} />
					</div>
				}
			/>

			<div className="mt-8">
				<AppCard>
					<div className="text-lg font-bold text-center">Place a Bid</div>
					<ChallengeAuctionPriceChart
						position={position}
						challengeStartMs={startMs}
						phase1Ms={phase1Ms}
						phase2Ms={phase2Ms}
						auctionPrice={auctionPrice}
						marketPrice={marketPrice}
					/>
					<AuctionBidAction
						position={position}
						challenge={challenge}
						auctionPrice={auctionPrice}
						onBidSuccess={() => {
							queryClient.invalidateQueries({ queryKey: ["api", "challenges"] });
							queryClient.invalidateQueries({ queryKey: ["api", "positions"] });
							setNavigating(true);
						}}
					/>
				</AppCard>
			</div>
		</div>
	);
}
