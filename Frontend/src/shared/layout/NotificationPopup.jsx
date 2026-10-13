import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HiOutlineBell, HiOutlineCheckCircle, HiOutlineExclamationCircle, HiOutlineClock } from 'react-icons/hi2';
import { cn } from '@/lib/utils';
import Button from '@shared/components/ui/Button';

const NotificationPopup = ({ notifications, onMarkAsRead, onMarkAllAsRead, onClose, isSeller, onNotificationClick }) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: "spring", damping: 20, stiffness: 300 }}
            className="fixed md:absolute top-14 md:top-full left-0 md:left-auto md:right-0 mt-0 md:mt-4 w-full md:w-[380px] bg-white rounded-b-2xl md:rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] md:border border-[#EDE8E0] overflow-hidden z-50 max-h-[80vh] md:h-auto flex flex-col"
        >
            <div className="p-4 border-b border-[#EDE8E0] flex items-center justify-between bg-[#FAF7F2] flex-shrink-0">
                <div className="flex items-center gap-2">
                    <div className={cn("h-8 w-8 rounded-lg flex items-center justify-center", isSeller ? "bg-[#FFF3EB] text-[#FF6A00]" : "bg-primary/10 text-primary")}>
                        <HiOutlineBell className="h-4 w-4" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 tracking-tight">Notifications</h3>
                </div>
                {notifications.length > 0 && (
                    <button
                        onClick={onMarkAllAsRead}
                        className={cn("text-[10px] font-bold uppercase tracking-widest transition-colors", isSeller ? "text-[#FF6A00] hover:text-[#E85D04]" : "text-primary hover:text-primary/80")}
                    >
                        Mark all as read
                    </button>
                )}
            </div>

            <div className="flex-1 md:max-h-[400px] overflow-y-auto custom-scrollbar">
                {notifications.length > 0 ? (
                    <div className="divide-y divide-[#EDE8E0]/60">
                        {notifications.map((notif) => (
                            <div
                                key={notif._id}
                                className={cn(
                                    "p-4 hover:bg-[#FAF7F2] transition-all cursor-pointer group relative",
                                    !notif.isRead && (isSeller ? "bg-[#FFF3EB]/40" : "bg-primary/[0.02]")
                                )}
                                onClick={() => {
                                    if (onNotificationClick) {
                                        onNotificationClick(notif);
                                    } else if (!notif.isRead) {
                                        onMarkAsRead(notif._id);
                                    }
                                }}
                            >
                                {!notif.isRead && (
                                    <div className={cn("absolute left-0 top-0 bottom-0 w-1 rounded-r-full", isSeller ? "bg-[#FF6A00]" : "bg-primary")} />
                                )}
                                <div className="flex gap-4">
                                    <div className={cn(
                                        "h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110",
                                        notif.type === 'order' ? "bg-emerald-50 text-emerald-600" :
                                            notif.type === 'payment' ? "bg-amber-50 text-amber-600" :
                                                (isSeller ? "bg-[#FFF3EB] text-[#FF6A00]" : "bg-blue-50 text-blue-600")
                                    )}>
                                        {notif.type === 'order' ? <HiOutlineCheckCircle size={20} /> :
                                            notif.type === 'payment' ? <HiOutlineClock size={20} /> :
                                                <HiOutlineExclamationCircle size={20} />}
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex items-center justify-between mb-1">
                                            <p className={cn(
                                                "text-xs font-bold tracking-tight",
                                                notif.isRead ? "text-slate-600" : "text-slate-900"
                                            )}>
                                                {notif.title}
                                            </p>
                                            <span className="text-[9px] font-medium text-slate-400">
                                                {new Date(notif.createdAt).toLocaleDateString()}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 font-normal leading-relaxed line-clamp-2">
                                            {notif.message}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="py-12 px-6 text-center">
                        <div className="h-16 w-16 bg-[#FAF7F2] rounded-full flex items-center justify-center mx-auto mb-4 border border-[#EDE8E0]">
                            <HiOutlineBell className="h-8 w-8 text-[#9E8F7E]" />
                        </div>
                        <p className="text-sm font-bold text-slate-900 mb-1">No New Notifications</p>
                        <p className="text-xs text-slate-400 font-medium">We'll alert you when something happens.</p>
                    </div>
                )}
            </div>

            <div className="p-3 bg-[#FAF7F2] border-t border-[#EDE8E0] text-center flex-shrink-0">
                <button
                    onClick={onClose}
                    className="text-[10px] font-bold text-[#5C5247] hover:text-[#1A1A1A] uppercase tracking-widest transition-colors"
                >
                    Close Panel
                </button>
            </div>
        </motion.div>
    );
};

export default NotificationPopup;
