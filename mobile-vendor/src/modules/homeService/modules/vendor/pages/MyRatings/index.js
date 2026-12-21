import { Button, Div, H2, H3, H4, Main, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import React, { useState, useEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiStar, FiArrowLeft, FiUser, FiCalendar, FiMessageSquare, FiFilter, FiLoader } from "@/dom/react-icons";
import { toast } from "@/dom/toast";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import { getRatings } from "@/modules/homeService/modules/vendor/services/bookingService";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";

import { hsSession } from "@/modules/homeService/lib/storage";

const MyRatings = () => {
  const navigate = useNavigate();
  const [ratings, setRatings] = useState([]);
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(() => !hsSession.getItem('vendor_my_ratings_cache'));
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0 });

  const fetchRatings = async (page = 1) => {
    try {
      const hasCache = !!hsSession.getItem('vendor_my_ratings_cache');
      if (page === 1 && !hasCache) setIsLoading(true);
      const response = await getRatings({ page, limit: 10 });
      if (response.success) {
        if (page === 1) {
          setRatings(response.data);
          try {
            hsSession.setItem('vendor_my_ratings_cache', JSON.stringify({
              data: response.data,
              stats: response.stats,
              pagination: response.pagination
            }));
          } catch (e) {
            console.warn('hsSession quota exceeded, unable to cache ratings:', e);
          }
        } else {
          setRatings(prev => [...prev, ...response.data]);
        }
        setStats(response.stats);
        setPagination(response.pagination);
      } else {
        toast.error(response.message || 'Failed to fetch ratings');
      }
    } catch (error) {
      console.error('Error fetching ratings:', error);
      toast.error('Failed to load ratings');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    try {
      const cached = hsSession.getItem('vendor_my_ratings_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.data) setRatings(parsed.data);
        if (parsed.stats) setStats(parsed.stats);
        if (parsed.pagination) setPagination(parsed.pagination);
        setIsLoading(false);
      }
    } catch (e) {}
    fetchRatings(1);
  }, []);

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  const RatingBar = ({ star, count, total }) => {
    const percentage = total > 0 ? (count / total) * 100 : 0;
    return (
      <Div className="flex items-center gap-3">
        <Div className="flex items-center gap-1 w-8">
          <Span className="text-xs font-bold text-gray-600">{star}</Span>
          <FiStar className="w-3 h-3 text-yellow-400 fill-yellow-400" />
        </Div>
        <Div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
          <Div
            className="h-full bg-yellow-400 rounded-full transition-all duration-500"
            style={{ width: `${percentage}%` }}
          />
        </Div>
        <Span className="text-xs font-medium text-gray-400 w-8 text-right">{count}</Span>
      </Div>
    );
  };

  if (isLoading && pagination.page === 1 && ratings.length === 0) {
    return (
      <Div className="min-h-screen bg-gray-50 pb-24">
        <Header title="My Ratings" />
        <Main className="px-3.5 py-4 space-y-4 animate-pulse">
          <Div className="bg-white rounded-md p-4 h-24 border border-gray-100"></Div>
          <Div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Div key={i} className="bg-white rounded-md p-4 h-28 border border-gray-100"></Div>
            ))}
          </Div>
        </Main>
      </Div>
    );
  }

  return (
    <Div className="min-h-screen bg-gray-50 pb-24">
      <Header title="My Ratings" />

      <Main className="px-3.5 py-4 space-y-4">
        {/* Overall Rating Stats */}
        {stats && (
          <Div className="bg-white rounded-md p-3.5 shadow-2xs border border-gray-100">
            <Div className="grid grid-cols-5 gap-3">
              <Div className="col-span-2 flex flex-col items-center justify-center border-r border-gray-100 pr-2">
                <H2 className="text-3xl font-black text-gray-900 mb-0.5">
                  {stats.averageRating?.toFixed(1) || '0.0'}
                </H2>
                <Div className="flex gap-0.5 mb-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <FiStar
                      key={s}
                      className={`w-3 h-3 ${s <= Math.round(stats.averageRating) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`}
                    />
                  ))}
                </Div>
                <P className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">
                  {stats.totalReviews} Reviews
                </P>
              </Div>
              <Div className="col-span-3 space-y-1 py-0.5">
                <RatingBar star={5} count={stats.star5} total={stats.totalReviews} />
                <RatingBar star={4} count={stats.star4} total={stats.totalReviews} />
                <RatingBar star={3} count={stats.star3} total={stats.totalReviews} />
                <RatingBar star={2} count={stats.star2} total={stats.totalReviews} />
                <RatingBar star={1} count={stats.star1} total={stats.totalReviews} />
              </Div>
            </Div>
          </Div>
        )}

        {/* Reviews List */}
        <Div className="space-y-3">
          <Div className="px-1">
            <H3 className="text-sm font-bold text-gray-950">Recent Feedback</H3>
          </Div>

          {ratings.length > 0 ? (
            ratings.map((rating, idx) => (
              <Div key={idx} className="bg-white rounded-md p-3 shadow-2xs border border-gray-100 space-y-2.5">
                <Div className="flex justify-between items-start flex-wrap gap-2">
                  <Div className="flex gap-2.5 min-w-0 flex-1">
                    <Div className="w-8 h-8 rounded-md bg-teal-50 flex items-center justify-center overflow-hidden border border-teal-100/50 shrink-0">
                      {rating.userId?.profilePhoto ? (
                        <Img src={rating.userId.profilePhoto} alt={rating.userId.name} className="w-full h-full object-cover" />
                      ) : (
                        <FiUser className="w-4 h-4 text-teal-400" />
                      )}
                    </Div>
                    <Div className="min-w-0 flex-1">
                      <H4 className="text-xs font-bold text-gray-900 leading-snug truncate">{rating.userId?.name || 'Customer'}</H4>
                      <Div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <Div className="flex shrink-0">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <FiStar
                              key={s}
                              className={`w-2.5 h-2.5 ${s <= rating.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`}
                            />
                          ))}
                        </Div>
                        <Span className="text-[9px] font-bold text-gray-400 uppercase shrink-0">{formatDate(rating.reviewedAt)}</Span>
                      </Div>
                    </Div>
                  </Div>
                  <Div className="bg-gray-50 px-2 py-0.5 rounded-md border border-gray-100 max-w-full">
                    <Span className="text-[9px] font-bold text-gray-500 uppercase leading-snug break-words">{rating.serviceId?.title || rating.serviceName}</Span>
                  </Div>
                </Div>

                {rating.review && (
                  <P className="text-gray-600 text-xs leading-relaxed font-medium pl-1.5 border-l-2 border-teal-500/20">
                    "{rating.review}"
                  </P>
                )}

                {rating.reviewImages && rating.reviewImages.length > 0 && (
                  <Div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
                    {rating.reviewImages.map((img, i) => (
                      <Img key={i} src={img} className="w-14 h-14 rounded-md object-cover shrink-0 border border-gray-100" alt="Review" />
                    ))}
                  </Div>
                )}

                {rating.workerId && (
                  <Div className="pt-2 border-t border-gray-50 flex items-center justify-between">
                    <Div className="flex items-center gap-1.5">
                      <Span className="text-[9px] font-bold text-gray-400 uppercase">Service by:</Span>
                      <Span className="text-[10px] font-bold text-teal-600">{rating.workerId.name}</Span>
                    </Div>
                    <Span className="text-[9px] font-bold text-gray-300">#{rating.bookingNumber}</Span>
                  </Div>
                )}
              </Div>
            ))
          ) : (
            <Div className="text-center py-12 bg-white rounded-md border border-dashed border-gray-200">
              <Div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-3">
                <FiMessageSquare className="w-6 h-6 text-gray-200" />
              </Div>
              <P className="text-gray-400 font-bold uppercase tracking-widest text-xs">No ratings yet</P>
            </Div>
          )}

          {/* Load More */}
          {pagination.total > ratings.length && (
            <Button
              onClick={() => fetchRatings(pagination.page + 1)}
              className="w-full py-2.5 bg-white rounded-md border border-gray-200 text-gray-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-2xs"
            >
              {isLoading ? <FiLoader className="animate-spin" /> : 'Load More Reviews'}
            </Button>
          )}
        </Div>
      </Main>
    </Div>
  );
};

export default MyRatings;
