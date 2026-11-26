import Image from "next/image";
import { useTranslations } from "next-intl";
import { FEATURES } from "@/lib/features";
import { Link } from "@/lib/i18n";

export const REPO_URL = "https://github.com/nahueroldan/futbolytics";

export function SiteFooter() {
	const t = useTranslations("Footer");
	return (
		<footer className="mt-16 border-t-4 border-gold bg-pitch-deep text-chalk">
			<div className="mx-auto flex max-w-6xl flex-col gap-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 text-sm text-chalk/80">
				<Image
					src="/logos/futbolytics-ball.webp"
					alt=""
					width={40}
					height={40}
					unoptimized
					className="mb-1 size-10"
				/>
				<p>{t("attribution")}</p>
				<p>{t("disclaimer")}</p>
				<p>
					{FEATURES.methodology ? (
						<>
							<Link
								href="/metodologia"
								className="font-medium text-chalk underline"
							>
								{t("methodology")}
							</Link>{" "}
						</>
					) : null}
					<a
						href={REPO_URL}
						className={`${FEATURES.methodology ? "ml-4 " : ""}font-medium text-chalk underline`}
					>
						{t("repo")}
					</a>
				</p>
			</div>
		</footer>
	);
}
