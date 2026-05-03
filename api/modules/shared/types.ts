export interface PaginatedResponse<T> {
	data: T[];
	meta: {
		total: number;
		page: number;
		per_page: number;
	};
}

export interface ApiResponse<T> {
	data: T;
}
