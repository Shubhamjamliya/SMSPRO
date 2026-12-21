import { Div, H3, P, Span } from "@/dom/elements";
import React from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiMapPin, FiClock, FiArrowRight } from "@/dom/react-icons";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import StatusBadge from "@/modules/homeService/modules/vendor/components/common/StatusBadge";
import PriceDisplay from "@/modules/homeService/modules/vendor/components/common/PriceDisplay";
import ServiceTypeBadge from "@/modules/homeService/modules/vendor/components/bookings/ServiceTypeBadge";

const BookingCard = ({ booking, onClick }) => {
  const navigate = useNavigate();

  const hexToRgba = (hex, alpha) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  const handleClick = () => {
    if (onClick) {
      onClick(booking);
    } else {
      navigate(`/vendor/booking/${booking.id}`);
    }
  };

  return (
    <Div
      onClick={handleClick}
      className="rounded-2xl p-5 shadow-lg relative overflow-hidden border-2 transition-all active:scale-[0.98] cursor-pointer"
      style={{
        background: 'linear-gradient(135deg, #FFFFFF 0%, #F9FAFB 100%)',
        borderColor: hexToRgba(themeColors.icon, 0.2),
        boxShadow: `0 4px 12px ${hexToRgba(themeColors.icon, 0.1)}`,
      }}
    >
      {/* Header */}
      <Div className="flex items-start justify-between mb-4">
        <Div className="flex-1">
          <Div className="flex items-center gap-2 mb-2">
            <ServiceTypeBadge serviceType={booking.serviceType} />
            <StatusBadge status={booking.status} size="sm" />
          </Div>
          <H3 className="font-bold text-lg text-gray-900 mb-1">
            {booking.user?.name || 'Customer'}
          </H3>
        </Div>
        <FiArrowRight className="w-5 h-5 text-gray-400 flex-shrink-0" />
      </Div>

      {/* Details */}
      <Div className="space-y-2 mb-4">
        {booking.location?.address && (
          <Div className="flex items-start gap-2">
            <FiMapPin className="w-4 h-4 text-gray-500 mt-0.5 flex-shrink-0" />
            <P className="text-sm text-gray-600 flex-1 line-clamp-2">
              {booking.location.address}
            </P>
            {booking.location?.distance && (
              <Span className="text-xs text-gray-500 whitespace-nowrap ml-2">
                {(() => {
                  const d = parseFloat(booking.location.distance);
                  return isNaN(d) ? booking.location.distance : `${d.toFixed(1)} km`;
                })()}
              </Span>
            )}
          </Div>
        )}

        {booking.timeSlot && (
          <Div className="flex items-center gap-2">
            <FiClock className="w-4 h-4 text-gray-500" />
            <P className="text-sm text-gray-600">
              {booking.timeSlot.date} at {booking.timeSlot.time}
            </P>
          </Div>
        )}

        {booking.assignedTo && (
          <Div className="flex items-center gap-2">
            <Span className="text-xs text-gray-500">Assigned to:</Span>
            <Span className="text-sm font-semibold text-gray-900">
              {typeof booking.assignedTo === 'string'
                ? booking.assignedTo
                : booking.assignedTo.workerName || 'Self'}
            </Span>
          </Div>
        )}
      </Div>

      {/* Footer */}
      <Div className="flex items-center justify-between pt-4 border-t border-gray-100">
        <PriceDisplay amount={booking.price || 0} size="lg" />
        <Span className="text-xs text-gray-500">
          ID: {booking.id?.slice(-6) || 'N/A'}
        </Span>
      </Div>
    </Div>
  );
};

export default BookingCard;

