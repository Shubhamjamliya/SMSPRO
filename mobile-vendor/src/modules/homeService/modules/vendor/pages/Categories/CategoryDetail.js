import { Button, Div, H2, H3, H4, Main, P, Span } from "@/dom/elements";
import { Img, SvgPath, SvgRoot } from "@/dom/media";
import { document } from "@/dom/browser";
import React, { useState, useEffect } from 'react';
import { createPortal } from "@/dom/portal";
import { useParams, useLocation } from "@/modules/homeService/lib/router";
import { FiGrid, FiStar, FiTag, FiAward, FiX, FiCheckCircle } from "@/dom/react-icons";
import { toast } from "@/dom/toast";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";
import { vendorCategoryService } from "@/modules/homeService/modules/vendor/services/vendorCategoryService";
import LogoLoader from "@/modules/homeService/components/common/LogoLoader";

// A service can have multiple packages/variants (e.g. "2 Pin" vs "3 Pin") each paying the
// vendor a different amount — show a single figure when they all match, a min-max range otherwise.
const formatVendorPayout = (priceDetails) => {
  const min = Number(priceDetails?.vendorProfitMin) || 0;
  const max = Number(priceDetails?.vendorProfitMax ?? priceDetails?.vendorProfit) || 0;
  if (max <= 0) return null;
  if (min > 0 && min !== max) return `₹${min.toFixed(0)} - ₹${max.toFixed(0)}`;
  return `₹${max.toFixed(0)}`;
};

const CategoryDetail = () => {
  const { categoryId } = useParams();
  const location = useLocation();
  const category = location.state?.category || {};

  const [brands, setBrands] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [services, setServices] = useState([]);
  const [isLoadingServices, setIsLoadingServices] = useState(false);

  useEffect(() => {
    const fetchBrands = async () => {
      try {
        setIsLoading(true);
        const res = await vendorCategoryService.getCategoryBrands(categoryId);
        if (res.success) {
          const fetchedBrands = res.brands || [];
          setBrands(fetchedBrands);
          if (fetchedBrands.length === 0) {
            setIsLoadingServices(true);
            try {
              const resServices = await vendorCategoryService.getBrandServices(categoryId, 'null');
              if (resServices.success) {
                setServices(resServices.services || []);
              }
            } catch (err) {
              console.error('Failed to fetch brand-less services:', err);
            } finally {
              setIsLoadingServices(false);
            }
          }
        }
      } catch (err) {
        console.error(err);
        toast.error('Failed to load brands');
      } finally {
        setIsLoading(false);
      }
    };
    fetchBrands();
  }, [categoryId]);

  const handleBrandClick = async (brand) => {
    setSelectedBrand(brand);
    setIsLoadingServices(true);
    setServices([]);

    try {
      const res = await vendorCategoryService.getBrandServices(categoryId, brand.id);
      if (res.success) {
        setServices(res.services || []);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load services for this brand');
    } finally {
      setIsLoadingServices(false);
    }
  };

  return (
    <Div className="min-h-screen pb-24" style={{ background: themeColors.backgroundGradient }}>
      <Header title={category.title || 'Category Details'} showBack={true} />

      <Main className="px-3.5 pt-3 max-w-lg mx-auto">

        {/* Category Hero Section (Horizontal Layout) */}
        <Div className="flex items-center gap-3 mb-4 bg-white rounded-md p-3 border border-gray-100 shadow-2xs">
          {/* Left Side: Image/Icon */}
          <Div className="w-12 h-12 rounded-md overflow-hidden flex items-center justify-center bg-hs-brand/10 border border-hs-brand/20 flex-shrink-0 shadow-2xs">
            {category.imageUrl ? (
              <Img src={category.imageUrl} alt={category.title} className="w-full h-full object-cover" />
            ) : (
              <FiGrid className="w-6 h-6 text-hs-brand" />
            )}
          </Div>

          {/* Right Side: Info */}
          <Div className="flex-1 min-w-0">
            <H2 className="text-xs font-bold text-gray-950 leading-tight truncate">{category.title || 'Category'}</H2>
            {category.description && (
              <P className="text-[10px] text-gray-500 mt-0.5 line-clamp-1 font-medium">{category.description}</P>
            )}
            <Div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <Span className="px-1.5 py-0.5 bg-hs-brand/10 text-hs-brand text-[9px] font-bold rounded-md uppercase tracking-wider">
                Service Category
              </Span>
              <Span className="px-1.5 py-0.5 bg-gray-100 text-gray-500 text-[9px] font-bold rounded-md">
                {brands.length} {brands.length === 1 ? 'Brand' : 'Brands'} available
              </Span>
            </Div>
          </Div>
        </Div>

        {/* Brands Section */}
        <Div className="flex items-center gap-1.5 mb-3 px-0.5">
          <Div className="w-1 h-4 rounded-md" style={{ background: themeColors.button }} />
          <H3 className="text-xs font-bold text-gray-800">
            {brands.length > 0 ? 'Brands & Types' : 'Services & Pricing'}
          </H3>
        </Div>

        {isLoading ? (
          <Div className="flex justify-center py-16"><LogoLoader /></Div>
        ) : brands.length === 0 ? (
          isLoadingServices ? (
            <Div className="flex justify-center py-16"><LogoLoader /></Div>
          ) : services.length === 0 ? (
            <Div className="text-center py-12 bg-white rounded-md border border-dashed border-gray-200 p-6 shadow-2xs">
              <FiTag className="w-10 h-10 text-gray-300 mx-auto mb-2" />
              <P className="text-gray-600 font-bold text-sm">No services configured</P>
              <P className="text-gray-400 text-xs mt-0.5 font-medium">Admin has not set up pricing or services for this category yet.</P>
            </Div>
          ) : (
            <Div className="space-y-2.5">
              {services.map(service => (
                <Div key={service.id} className="bg-white rounded-md p-2.5 shadow-2xs border border-gray-100 relative overflow-hidden text-left">
                  {/* Decorative accent */}
                  <Div className="absolute top-0 left-0 w-1 h-full" style={{ background: themeColors.button }} />

                  <Div className="flex justify-between items-start">
                    <Div className="pl-1">
                      <Div className="flex items-center gap-1.5 flex-wrap">
                        <H4 className="font-bold text-gray-900 text-xs">{service.title}</H4>
                        <Span className="inline-flex items-center gap-1 text-[8px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                          <FiCheckCircle className="w-2.5 h-2.5" />
                          Active
                        </Span>
                      </Div>
                      <Div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        {service.subCategory && (
                          <Span className="text-[9px] font-bold text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded-md border border-orange-100 uppercase tracking-wide">{service.subCategory}</Span>
                        )}
                        {service.duration && (
                          <Span className="text-[9px] font-bold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-md">{service.duration} mins</Span>
                        )}
                        {service.warranty && (
                          <Span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-md">{service.warranty} warranty</Span>
                        )}
                      </Div>
                      {formatVendorPayout(service.priceDetails) && (
                        <Div className="mt-1.5 inline-flex items-center gap-1 bg-green-50 border border-green-100 px-2 py-1 rounded-md">
                          <Span className="text-[9px] font-bold text-green-700 uppercase tracking-wide">Partner Payout</Span>
                          <Span className="text-xs font-black text-green-700">{formatVendorPayout(service.priceDetails)}</Span>
                        </Div>
                      )}
                    </Div>
                  </Div>
                </Div>
              ))}
            </Div>
          )
        ) : (
          <Div className="grid grid-cols-2 gap-2.5">
            {brands.map((brand) => (
              <Div
                key={brand.id}
                onClick={() => handleBrandClick(brand)}
                className="bg-white rounded-md p-2.5 border border-gray-100 shadow-2xs flex flex-col items-center text-center gap-1.5 relative cursor-pointer transition-all"
              >
                {/* Popular badge */}
                {brand.isPopular && (
                  <Span
                    className="absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[8px] font-bold rounded-md uppercase tracking-wider text-white"
                    style={{ background: themeColors.button }}
                  >
                    Popular
                  </Span>
                )}
                {brand.isFeatured && !brand.isPopular && (
                  <Span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[8px] font-bold bg-amber-500 text-white rounded-md uppercase tracking-wider">
                    Featured
                  </Span>
                )}

                {/* Brand Icon */}
                <Div className="w-9 h-9 rounded-md overflow-hidden flex items-center justify-center bg-gray-50 border border-gray-100 shadow-2xs mt-1">
                  {brand.iconUrl ? (
                    <Img src={brand.iconUrl} alt={brand.title} className="w-full h-full object-cover" />
                  ) : (
                    <FiAward className="w-4 h-4 text-gray-400" />
                  )}
                </Div>

                {/* Title */}
                <H4 className="font-bold text-gray-900 text-xs leading-tight line-clamp-2">{brand.title}</H4>

                {/* Badge label */}
                {brand.badge && (
                  <Span className="px-1.5 py-0.5 bg-orange-50 text-orange-600 text-[9px] font-bold rounded-md">
                    {brand.badge}
                  </Span>
                )}

                {/* Rating */}
                {brand.rating > 0 && (
                  <Div className="flex items-center gap-1 text-amber-500">
                    <FiStar className="w-3 h-3 fill-amber-400" />
                    <Span className="text-[10px] font-bold text-gray-700">{brand.rating.toFixed(1)}</Span>
                  </Div>
                )}
              </Div>
            ))}
          </Div>
        )}
      </Main>

      {/* Services Full Page View */}
      {selectedBrand && createPortal(
        <Div className="fixed inset-0 z-[9999] bg-white flex flex-col h-full w-full animate-fadeIn">
          {/* Header */}
          <Div className="flex items-center gap-2.5 p-3.5 border-b border-gray-100 bg-white">
            <Button
              onClick={() => setSelectedBrand(null)}
              className="p-1 rounded-md text-gray-600 transition-colors"
            >
              <SvgRoot className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <SvgPath strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </SvgRoot>
            </Button>
            <Div className="flex items-center gap-2.5">
              <Div className="w-9 h-9 bg-white rounded-md shadow-2xs border border-gray-100 overflow-hidden flex items-center justify-center p-1">
                {selectedBrand.iconUrl ? (
                  <Img src={selectedBrand.iconUrl} alt={selectedBrand.title} className="w-full h-full object-contain" />
                ) : (
                  <FiAward className="w-4 h-4 text-gray-400" />
                )}
              </Div>
              <Div>
                <H3 className="font-bold text-gray-900 text-xs">{selectedBrand.title}</H3>
                <P className="text-[10px] text-gray-500 font-bold">Services & Pricing Details</P>
              </Div>
            </Div>
          </Div>

          {/* Content */}
          <Div className="p-3.5 overflow-y-auto flex-1 bg-gray-50/50">
            {isLoadingServices ? (
              <Div className="flex justify-center py-10"><LogoLoader /></Div>
            ) : services.length === 0 ? (
              <Div className="text-center py-10 bg-white rounded-md border border-gray-100 shadow-2xs p-4">
                <FiTag className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <P className="text-gray-600 font-bold text-xs">No services configured</P>
                <P className="text-gray-400 text-[10px] mt-0.5 font-medium">Admin has not set up pricing for {selectedBrand.title} yet.</P>
              </Div>
            ) : (
              <Div className="space-y-2.5">
                {services.map(service => (
                  <Div key={service.id} className="bg-white rounded-md p-2.5 shadow-2xs border border-gray-100 relative overflow-hidden">
                    {/* Decorative accent */}
                    <Div className="absolute top-0 left-0 w-1 h-full" style={{ background: themeColors.button }} />

                    <Div className="flex justify-between items-start">
                      <Div className="pl-1">
                        <Div className="flex items-center gap-1.5 flex-wrap">
                          <H4 className="font-bold text-gray-900 text-xs">{service.title}</H4>
                          <Span className="inline-flex items-center gap-1 text-[8px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                            <FiCheckCircle className="w-2.5 h-2.5" />
                            Active
                          </Span>
                        </Div>
                        <Div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          {service.subCategory && (
                            <Span className="text-[9px] font-bold text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded-md border border-orange-100 uppercase tracking-wide">{service.subCategory}</Span>
                          )}
                          {service.duration && (
                            <Span className="text-[9px] font-bold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-md">{service.duration} mins</Span>
                          )}
                          {service.warranty && (
                            <Span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-md">{service.warranty} warranty</Span>
                          )}
                        </Div>
                        {formatVendorPayout(service.priceDetails) && (
                          <Div className="mt-1.5 inline-flex items-center gap-1 bg-green-50 border border-green-100 px-2 py-1 rounded-md">
                            <Span className="text-[9px] font-bold text-green-700 uppercase tracking-wide">Partner Payout</Span>
                            <Span className="text-xs font-black text-green-700">{formatVendorPayout(service.priceDetails)}</Span>
                          </Div>
                        )}
                      </Div>
                    </Div>
                  </Div>
                ))}
              </Div>
            )}
          </Div>
        </Div>,
        document.body
      )}
    </Div>
  );
};

export default CategoryDetail;
