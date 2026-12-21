import { Div, P } from "@/dom/elements";
import React from 'react';
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown } from "@/dom/lucide";

const StatCard = ({
    label,
    value,
    icon: Icon,
    trend,
    trendDirection = 'up',
    description,
    color = 'text-blue-600',
    bg = 'bg-blue-50',
    onClick,
    className
}) => {
    return (
        <Div
            onClick={onClick}
            className={cn(
                "ds-stat-card group",
                onClick && "cursor-pointer",
                className
            )}
        >
            <Div className="flex flex-col space-y-3">
                <Div className="flex justify-between items-start">
                    <Div className={cn("ds-stat-card-icon", bg)}>
                        {Icon && <Icon className={cn("ds-icon-lg", color)} strokeWidth={2.5} />}
                    </Div>
                    {trend && (
                        <Div className={cn(
                            "ds-stat-card-trend",
                            trendDirection === 'up' ? 'text-green-600 bg-green-50' : 'text-red-600 bg-red-50'
                        )}>
                            {trendDirection === 'up' ? (
                                <TrendingUp className="ds-icon-sm mr-0.5" />
                            ) : (
                                <TrendingDown className="ds-icon-sm mr-0.5" />
                            )}
                            {trend}
                        </Div>
                    )}
                </Div>
                <Div>
                    <P className="ds-caption mb-1.5">{label}</P>
                    <P className="ds-stat-large">{value}</P>
                    {description && <P className="ds-description mt-1">{description}</P>}
                </Div>
            </Div>
        </Div>
    );
};

export default StatCard;
