// Valores con los que se renderiza Créditos en el servidor (estado inicial).
import balloonImg from '../../assets/macb/balloon-mac.webp';
import signatureImg from '../../assets/macb/signature.webp';
import type { Lang } from '../../i18n/ui';
import { langLinks, routes, useTranslations } from '../../i18n/utils';

export function buildCreditsView(lang: Lang) {
	const t = useTranslations(lang).credits;
	const links = langLinks('credits', lang);
	const row = ([k, v]: string[]) => ({ k, v });
	return {
		// En la plantilla, t.title es el encabezado visible («Créditos»).
		t: { ...t, title: t.heading }, ...links,
		href: { ...links.href, home: routes.home[lang] },
		ids: { far: 'clouds-far', near: 'clouds-near', farWrap: 'clouds-far-wrap', balloon: 'balloon' },
		img: { balloon: balloonImg.src, signature: signatureImg.src },
		colA: t.a.map(row), colB: t.b.map(row),
		soulP: false, optP: false, togTheme: 'theme', togPop: 'pop', togOpt: 'calm',
	};
}

export type CreditsView = ReturnType<typeof buildCreditsView>;
