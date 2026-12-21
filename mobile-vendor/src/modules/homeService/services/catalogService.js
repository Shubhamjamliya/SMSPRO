import api, { apiCache } from "@/modules/homeService/services/api";
import { uploadToCloudinary } from "@/modules/homeService/utils/cloudinaryUpload";

import { hsLocal } from "@/modules/homeService/lib/storage";

/**
 * Vendor Catalog API calls
 */
export const vendorCatalogService = {

};

/**
 * Public Catalog Service (for user app - no authentication required)
 * Now with caching for faster data retrieval
 */
export const publicCatalogService = {
  // Get all active categories (cached for 30 seconds)
  getCategories: async (zoneId) => {
    const lat = hsLocal.getItem('user_lat');
    const lng = hsLocal.getItem('user_lng');

    const queryParams = new URLSearchParams();
    if (zoneId) queryParams.append('zoneId', zoneId);
    if (lat && lng) {
      queryParams.append('lat', lat);
      queryParams.append('lng', lng);
    }

    const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
    const cacheKey = `public:categories:${zoneId || 'default'}:${lat || '0'}:${lng || '0'}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return cached;

    const response = await api.get(`/public/categories${queryString}`);
    if (response.data.success) {
      apiCache.set(cacheKey, response.data, 30);
    }
    return response.data;
  },

  getSubCategories: async (params = {}) => {
    const queryParams = new URLSearchParams();
    if (params.categoryId) queryParams.append('categoryId', params.categoryId);

    // Check cache
    const cacheKey = `public_subcats_${queryParams.toString()}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return cached;

    const response = await api.get(`/public/subcategories${queryParams.toString() ? `?${queryParams.toString()}` : ''}`);
    apiCache.set(cacheKey, response.data);
    return response.data;
  },

  // Get all active brands (formerly services)
  getBrands: async (params = {}) => {
    const queryParams = new URLSearchParams();
    if (params.categoryId) queryParams.append('categoryId', params.categoryId);
    if (params.subCategoryId) queryParams.append('subCategoryId', params.subCategoryId);
    if (params.categorySlug) queryParams.append('categorySlug', params.categorySlug);
    if (params.search) queryParams.append('search', params.search);
    if (params.cityId) queryParams.append('cityId', params.cityId);

    // Zone: prefer an explicit param, otherwise fall back to the zone the user already
    // resolved into (same convention as getHomeData/getServices) — without this, callers
    // that only pass categoryId (e.g. CategoryPage) never send the zone at all.
    const zoneId = params.zoneId || hsLocal.getItem('user_zone_id');
    if (zoneId) queryParams.append('zoneId', zoneId);

    // Add user location if available for proximity-based filtering
    const lat = hsLocal.getItem('user_lat');
    const lng = hsLocal.getItem('user_lng');
    if (lat && lng) {
      queryParams.append('lat', lat);
      queryParams.append('lng', lng);
    }

    const cacheKey = `public:brands:${queryParams.toString()}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return cached;

    const response = await api.get(`/public/brands${queryParams.toString() ? `?${queryParams.toString()}` : ''}`);
    if (response.data.success) {
      apiCache.set(cacheKey, response.data, 30); // Reduced to 30 seconds
    }
    return response.data;
  },

  // Alias for backward compatibility if needed, but preferable to use getBrands
  getServices: async (params = {}) => {
    // New Service model endpoint
    const queryParams = new URLSearchParams();
    if (params.brandId) queryParams.append('brandId', params.brandId);
    if (params.brandSlug) queryParams.append('brandSlug', params.brandSlug);
    if (params.categoryId) queryParams.append('categoryId', params.categoryId);
    if (params.subCategoryId) queryParams.append('subCategoryId', params.subCategoryId);
    if (params.cityId) queryParams.append('cityId', params.cityId);
    if (params.search) queryParams.append('search', params.search);

    // Zone: prefer an explicit param, otherwise fall back to the zone the user already
    // resolved into. This is what actually drives price resolution in getPublicServices —
    // without it, resolvedZoneId stays null, no PricingConfig row can match, and every
    // price on the category page silently shows as 0/hidden even though a zone-specific
    // price is configured. CategoryPage's fetchServices() never passed zoneId explicitly,
    // so it was relying entirely on lat/lng being present, which isn't guaranteed.
    const zoneId = params.zoneId || hsLocal.getItem('user_zone_id');
    if (zoneId) queryParams.append('zoneId', zoneId);

    // Add user location if available for proximity-based filtering
    const lat = hsLocal.getItem('user_lat');
    const lng = hsLocal.getItem('user_lng');
    if (lat && lng) {
      queryParams.append('lat', lat);
      queryParams.append('lng', lng);
    }

    const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
    const cacheKey = `public:services:${queryString}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return cached;

    const response = await api.get(`/public/services${queryString}`);
    if (response.data?.success) {
      apiCache.set(cacheKey, response.data, 30);
    }
    return response.data;
  },

  // Get consolidated home data (cached for 2 minutes)
  getHomeData: async (cityId) => {
    const zoneId = hsLocal.getItem('user_zone_id');
    const lat = hsLocal.getItem('user_lat');
    const lng = hsLocal.getItem('user_lng');

    const queryParams = new URLSearchParams();
    if (zoneId) queryParams.append('zoneId', zoneId);
    if (cityId) queryParams.append('cityId', cityId);
    if (lat && lng) {
      queryParams.append('lat', lat);
      queryParams.append('lng', lng);
    }

    const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
    const cacheKey = `public:homeData:${zoneId || cityId || 'default'}:${lat || '0'}:${lng || '0'}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return cached;

    const response = await api.get(`/public/home-data${queryString}`);
    if (response.data.success) {
      apiCache.set(cacheKey, response.data, 120); // Enable cache for 120 seconds to prevent navigation refetches
    }
    return response.data;
  },

  // Invalidate all public caches (useful after admin updates)
  invalidateCache: () => {
    apiCache.invalidatePrefix('public:');
  }
};

