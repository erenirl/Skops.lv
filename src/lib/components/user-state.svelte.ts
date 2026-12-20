import { getContext, setContext } from 'svelte';
import type { FavoriteItem, PriceAlertItem, ProductCard } from '$lib/db/queries';

const USER_STATE_KEY = Symbol('skops-user-state');

export interface AlertModalTarget {
	id: number;
	title: string;
	imageUrl: string | null;
	minPriceCents: number | null;
	slug: string;
}

export class UserState {
	favoriteIds = $state<number[]>([]);
	favoriteItems = $state<FavoriteItem[]>([]);
	alerts = $state<PriceAlertItem[]>([]);
	favoritesOpen = $state(false);
	alertsOpen = $state(false);
	alertModalTarget = $state<AlertModalTarget | null>(null);
	favoritesLoading = $state(false);
	alertsLoading = $state(false);
	togglingIds = $state<number[]>([]);

	hydrate(favIds: number[], favItems: FavoriteItem[], alertItems: PriceAlertItem[]) {
		this.favoriteIds = favIds;
		this.favoriteItems = favItems;
		this.alerts = alertItems;
	}

	isFavorited(productId: number): boolean {
		return this.favoriteIds.includes(productId);
	}

	hasAlert(productId: number): boolean {
		return this.alerts.some((a) => a.productId === productId);
	}

	getAlertForProduct(productId: number): PriceAlertItem | undefined {
		return this.alerts.find((a) => a.productId === productId);
	}

	async toggleFavorite(productId: number): Promise<void> {
		if (this.togglingIds.includes(productId)) return;
		this.togglingIds = [...this.togglingIds, productId];

		// Optimistic toggle
		const wasFav = this.isFavorited(productId);
		this.favoriteIds = wasFav
			? this.favoriteIds.filter((id) => id !== productId)
			: [...this.favoriteIds, productId];

		try {
			const res = await fetch('/api/favorites', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ productId })
			});
			if (res.ok) {
				const data = (await res.json()) as {
					ids: number[];
					items: FavoriteItem[];
				};
				this.favoriteIds = data.ids;
				this.favoriteItems = data.items;
			} else {
				// Revert on failure
				this.favoriteIds = wasFav
					? [...this.favoriteIds, productId]
					: this.favoriteIds.filter((id) => id !== productId);
			}
		} catch {
			this.favoriteIds = wasFav
				? [...this.favoriteIds, productId]
				: this.favoriteIds.filter((id) => id !== productId);
		} finally {
			this.togglingIds = this.togglingIds.filter((id) => id !== productId);
		}
	}

	async refreshFavorites(): Promise<void> {
		this.favoritesLoading = true;
		try {
			const res = await fetch('/api/favorites');
			if (res.ok) {
				const data = (await res.json()) as { ids: number[]; items: FavoriteItem[] };
				this.favoriteIds = data.ids;
				this.favoriteItems = data.items;
			}
		} finally {
			this.favoritesLoading = false;
		}
	}

	async refreshAlerts(): Promise<void> {
		this.alertsLoading = true;
		try {
			const res = await fetch('/api/alerts');
			if (res.ok) {
				const data = (await res.json()) as { items: PriceAlertItem[] };
				this.alerts = data.items;
			}
		} finally {
			this.alertsLoading = false;
		}
	}

	openAlertModal(product: AlertModalTarget | ProductCard): void {
		this.alertModalTarget = {
			id: product.id,
			title: product.title,
			imageUrl: product.imageUrl,
			minPriceCents: product.minPriceCents,
			slug: product.slug
		};
	}

	closeAlertModal(): void {
		this.alertModalTarget = null;
	}

	async saveAlert(
		productId: number,
		targetPriceCents: number,
		email?: string
	): Promise<{ ok: boolean; error?: string }> {
		try {
			const res = await fetch('/api/alerts', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ productId, targetPriceCents, email: email || undefined })
			});
			const data = (await res.json()) as {
				ok: boolean;
				error?: string;
				items?: PriceAlertItem[];
			};
			if (res.ok && data.ok && data.items) {
				this.alerts = data.items;
				return { ok: true };
			}
			return { ok: false, error: data.error };
		} catch {
			return { ok: false, error: 'network_error' };
		}
	}

	async removeAlert(alertId: number): Promise<void> {
		const prev = this.alerts;
		this.alerts = this.alerts.filter((a) => a.id !== alertId);
		try {
			const res = await fetch(`/api/alerts?id=${encodeURIComponent(String(alertId))}`, {
				method: 'DELETE'
			});
			if (res.ok) {
				const data = (await res.json()) as { items: PriceAlertItem[] };
				this.alerts = data.items;
			} else {
				this.alerts = prev;
			}
		} catch {
			this.alerts = prev;
		}
	}

	openFavoritesDrawer(): void {
		this.alertsOpen = false;
		this.favoritesOpen = true;
		void this.refreshFavorites();
	}

	openAlertsDrawer(): void {
		this.favoritesOpen = false;
		this.alertsOpen = true;
		void this.refreshAlerts();
	}

	closeDrawers(): void {
		this.favoritesOpen = false;
		this.alertsOpen = false;
	}
}

export function createUserStateContext(): UserState {
	const state = new UserState();
	setContext(USER_STATE_KEY, state);
	return state;
}

export function getUserState(): UserState {
	return getContext<UserState>(USER_STATE_KEY);
}
