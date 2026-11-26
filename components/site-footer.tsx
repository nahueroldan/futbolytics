import Image from "next/image";
import { useTranslations } from "next-intl";

export const REPO_URL = "https://github.com/nahueroldan/futbolytics";

export function SiteFooter() {
	const t = useTranslations("Footer");
	return (
		<footer className="mt-16 border-t-4 border-gold bg-pitch-deep text-chalk">
			<div className="mx-auto flex max-w-6xl flex-col gap-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(6rem,calc(env(safe-area-inset-bottom)+5rem))] pt-8 text-sm text-chalk/80">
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
					<a href={REPO_URL} className="font-medium text-chalk underline">
						{t("repo")}
					</a>
				</p>
			</div>
		</footer>
	);
}
