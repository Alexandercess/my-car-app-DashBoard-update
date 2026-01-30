'use client';

import React, { useMemo, useState, useEffect } from 'react';
import {
    // ↓ 之后可能用的上的参数
    DollarSign, TrendingUp, Clock, Users, AlertTriangle,
    Star, CheckCircle2, Package, Calendar, Phone,
    ChevronRight, User, Car, Truck, Bus, Sun,
    Snowflake, CloudRain, Loader2, MapPin, MessageSquare,
    BarChart3, PieChart, TrendingDown, Bell, Zap,
    Shield, Trophy, Target, Heart, ThumbsUp
} from 'lucide-react';
import { AreaChart, Area, BarChart, Bar, PieChart as RechartsPie, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

// ==================== 类型定义 ====================
interface DashboardProps {
    //只是any警告，别管，能用
    customers: any[];
    bookings: any[];
    supplies: any[];
    packages: any[];
    addons: any[];
    merchantSettings: any;
    weather: { temp: number; isRaining: boolean };
    lang: 'en' | 'zh';
    onSwitchTab?: (tab: string) => void;
    onSelectCustomer?: (id: string) => void;
    onSelectBooking?: (id: string) => void;
    onToggleWinterMode?: () => void;
}

interface QuickAction {
    id: string;
    label: string;
    labelZh: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
    action: () => void;
}

interface TodoItem {
    id: string;
    type: 'low_stock' | 'vip_followup' | 'booking_confirmation' | 'invoice_pending';
    title: string;
    titleZh: string;
    description: string;
    descriptionZh: string;
    priority: 'high' | 'medium' | 'low';
    customerId?: string;
    bookingId?: string;
    supplyId?: string;
    time?: string;
}

// ==================== 智能工作台组件 ====================
export default function Dashboard({
                                      customers,
                                      bookings,
                                      supplies,
                                      packages,
                                      merchantSettings,
                                      weather,
                                      lang,
                                      onSwitchTab,
                                      onSelectCustomer,
                                      onSelectBooking,
                                      onToggleWinterMode
                                  }: DashboardProps) {
    const [timeOfDay, setTimeOfDay] = useState<'morning' | 'afternoon' | 'evening'>('morning');
    const [isLoading, setIsLoading] = useState(false);

    // 根据时间设置问候语
    useEffect(() => {
        const hour = new Date().getHours();
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (hour < 12) setTimeOfDay('morning');
        else if (hour < 18) setTimeOfDay('afternoon');
        else setTimeOfDay('evening');
    }, []);

    // ==================== 核心数据计算 ====================
    const dashboardStats = useMemo(() => {
        const todayStr = new Date().toISOString().split('T')[0];
        const todayBookings = bookings.filter(b => b.date === todayStr);
        const completedToday = todayBookings.filter(b => b.status === 'completed');
        const confirmedToday = todayBookings.filter(b => b.status === 'confirmed');
        const pendingToday = todayBookings.filter(b => b.status === 'pending');

        // 计算今日收入
        const todayRevenue = completedToday.reduce((sum, b) => sum + b.total, 0);

        // 计算今日成本与利润
        const todayCost = completedToday.reduce((sum, booking) => {
            if (!booking.suppliesUsed) return sum;
            return sum + booking.suppliesUsed.reduce((cost: number, usage: any) => {
                const supply = supplies.find(s => s.id === usage.supplyId);
                return cost + (supply?.costPerUnit || 0) * usage.amount;
            }, 0);
        }, 0);

        const todayProfit = todayRevenue - todayCost;
        const profitMargin = todayRevenue > 0 ? (todayProfit / todayRevenue) * 100 : 0;

        // 本周数据
        const startOfWeek = new Date();
        startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
        const weekStartStr = startOfWeek.toISOString().split('T')[0];

        const weekBookings = bookings.filter(b => b.date >= weekStartStr && b.status === 'completed');
        const weekRevenue = weekBookings.reduce((sum, b) => sum + b.total, 0);

        // 上周同比
        const lastWeekStart = new Date(startOfWeek);
        lastWeekStart.setDate(lastWeekStart.getDate() - 7);
        const lastWeekStartStr = lastWeekStart.toISOString().split('T')[0];
        const lastWeekEnd = new Date(startOfWeek);
        lastWeekEnd.setDate(lastWeekEnd.getDate() - 1);
        const lastWeekEndStr = lastWeekEnd.toISOString().split('T')[0];

        const lastWeekBookings = bookings.filter(b =>
            b.date >= lastWeekStartStr && b.date <= lastWeekEndStr && b.status === 'completed'
        );
        const lastWeekRevenue = lastWeekBookings.reduce((sum, b) => sum + b.total, 0);
        const weekOverWeekChange = lastWeekRevenue > 0 ?
            ((weekRevenue - lastWeekRevenue) / lastWeekRevenue) * 100 : weekRevenue > 0 ? 100 : 0;

        // 低库存预警
        const lowStockSupplies = supplies.filter(s => s.currentStock <= s.minStock);

        // VIP客户跟进提醒（90天未消费的高价值客户）
        const vipFollowUps = customers.filter(c => {
            if (!c.lastVisit || c.totalSpent < 500) return false;
            const lastVisitDate = new Date(c.lastVisit);
            const daysSinceLastVisit = Math.floor((new Date().getTime() - lastVisitDate.getTime()) / (1000 * 60 * 60 * 24));
            return daysSinceLastVisit > 90;
        }).slice(0, 3);

        // 即将开始的预约（30分钟内）
        const now = new Date();
        const upcomingBookings = todayBookings
            .filter(b => {
                if (b.status !== 'confirmed') return false;
                const [hours, minutes] = b.time.split(':').map(Number);
                const bookingTime = new Date();
                bookingTime.setHours(hours, minutes, 0, 0);
                const minutesUntil = (bookingTime.getTime() - now.getTime()) / (1000 * 60);
                return minutesUntil > 0 && minutesUntil <= 30;
            })
            .sort((a, b) => a.time.localeCompare(b.time));

        // 热门套餐分析
        const packagePopularity = packages.map(pkg => {
            const count = bookings.filter(b => b.packageId === pkg.id && b.status === 'completed').length;
            const revenue = bookings
                .filter(b => b.packageId === pkg.id && b.status === 'completed')
                .reduce((sum, b) => sum + b.total, 0);
            return {
                id: pkg.id,
                name: lang === 'zh' ? pkg.nameZh : pkg.name,
                count,
                revenue,
                color: pkg.seasonal === 'winter' ? '#06b6d4' : pkg.seasonal === 'summer' ? '#f59e0b' : '#3b82f6'
            };
        }).filter(p => p.count > 0).sort((a, b) => b.revenue - a.revenue);

        return {
            today: {
                revenue: todayRevenue,
                profit: todayProfit,
                cost: todayCost,
                margin: profitMargin,
                bookings: {
                    total: todayBookings.length,
                    completed: completedToday.length,
                    confirmed: confirmedToday.length,
                    pending: pendingToday.length
                }
            },
            week: {
                revenue: weekRevenue,
                change: weekOverWeekChange,
                bookings: weekBookings.length
            },
            alerts: {
                lowStock: lowStockSupplies.length,
                vipFollowUps: vipFollowUps.length,
                upcoming: upcomingBookings.length
            },
            upcomingBookings,
            vipFollowUps,
            lowStockSupplies: lowStockSupplies.slice(0, 3),
            packagePopularity: packagePopularity.slice(0, 5),
            greeting: {
                timeOfDay,
                icon: timeOfDay === 'morning' ? Sun : timeOfDay === 'afternoon' ? '☀️' : '🌙'
            }
        };
    }, [customers, bookings, supplies, packages, lang, timeOfDay]);

    // ==================== 快捷操作 ====================
    const quickActions: QuickAction[] = [
        {
            id: 'quick_booking',
            label: 'Quick Booking',
            labelZh: '快速预约',
            icon: Calendar,
            color: 'text-blue-600',
            bgColor: 'bg-blue-50 hover:bg-blue-100',
            action: () => onSwitchTab?.('calendar')
        },
        {
            id: 'add_customer',
            label: 'Add Customer',
            labelZh: '添加客户',
            icon: Users,
            color: 'text-green-600',
            bgColor: 'bg-green-50 hover:bg-green-100',
            action: () => onSwitchTab?.('customers')
        },
        {
            id: 'generate_invoice',
            label: 'Invoice',
            labelZh: '开发票',
            icon: DollarSign,
            color: 'text-purple-600',
            bgColor: 'bg-purple-50 hover:bg-purple-100',
            action: () => {
                const completed = bookings.filter(b => b.status === 'completed' && !b.invoiceGenerated);
                if (completed.length > 0) {
                    alert(lang === 'zh' ? `有${completed.length}个已完成预约可以开发票` : `${completed.length} completed bookings ready for invoicing`);
                } else {
                    alert(lang === 'zh' ? '暂无待开发票的预约' : 'No bookings ready for invoicing');
                }
            }
        },
        {
            id: 'winter_mode',
            label: merchantSettings.winterModeActive ? 'Winter ON' : 'Winter OFF',
            labelZh: merchantSettings.winterModeActive ? '冬季模式开' : '冬季模式关',
            icon: Snowflake,
            color: merchantSettings.winterModeActive ? 'text-cyan-600' : 'text-gray-400',
            bgColor: merchantSettings.winterModeActive ? 'bg-cyan-50 hover:bg-cyan-100' : 'bg-gray-50 hover:bg-gray-100',
            action: () => onToggleWinterMode?.()
        }
    ];

    // ==================== 待办事项 ====================
    const todoItems: TodoItem[] = useMemo(() => {
        const items: TodoItem[] = [];

        // 低库存待办
        dashboardStats.lowStockSupplies.forEach((supply: any) => {
            items.push({
                id: `stock_${supply.id}`,
                type: 'low_stock',
                title: `Low Stock: ${supply.name}`,
                titleZh: `库存预警: ${supply.nameZh}`,
                description: `Current: ${supply.currentStock} ${supply.unit}, Min: ${supply.minStock} ${supply.unit}`,
                descriptionZh: `当前: ${supply.currentStock} ${supply.unit}, 最低: ${supply.minStock} ${supply.unit}`,
                priority: supply.currentStock <= supply.minStock * 0.5 ? 'high' : 'medium',
                supplyId: supply.id
            });
        });

        // VIP客户跟进
        dashboardStats.vipFollowUps.forEach((customer: any, index: number) => {
            items.push({
                id: `vip_${customer.id}`,
                type: 'vip_followup',
                title: `Follow up with ${customer.name}`,
                titleZh: `联系VIP客户 ${customer.name}`,
                description: `Last visit: ${customer.lastVisit}, Total spent: $${customer.totalSpent}`,
                descriptionZh: `上次到店: ${customer.lastVisit}, 累计消费: $${customer.totalSpent}`,
                priority: 'medium',
                customerId: customer.id
            });
        });

        // 待确认预约
        const pendingConfirmations = bookings
            .filter((b: any) => b.status === 'pending' && b.date === new Date().toISOString().split('T')[0])
            .slice(0, 2);

        pendingConfirmations.forEach((booking: any) => {
            const customer = customers.find((c: any) => c.id === booking.customerId);
            items.push({
                id: `confirm_${booking.id}`,
                type: 'booking_confirmation',
                title: `Confirm booking for ${customer?.name || 'Customer'}`,
                titleZh: `确认${customer?.name || '客户'}的预约`,
                description: `Today at ${booking.time}, Package: ${booking.packageId}`,
                descriptionZh: `今天 ${booking.time}, 套餐: ${booking.packageId}`,
                priority: 'high',
                bookingId: booking.id,
                customerId: booking.customerId,
                time: booking.time
            });
        });

        return items.sort((a, b) => {
            const priorityOrder = { high: 0, medium: 1, low: 2 };
            return priorityOrder[a.priority] - priorityOrder[b.priority];
        });
    }, [dashboardStats, bookings, customers]);

    // ==================== 本周收入趋势数据 ====================
    const weeklyRevenueData = useMemo(() => {
        const days = [];
        const today = new Date();

        for (let i = 6; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];

            const dayBookings = bookings.filter((b: any) => b.date === dateStr && b.status === 'completed');
            const revenue = dayBookings.reduce((sum: number, b: any) => sum + b.total, 0);

            // 计算成本
            const cost = dayBookings.reduce((sum: number, booking: any) => {
                if (!booking.suppliesUsed) return sum;
                return sum + booking.suppliesUsed.reduce((costSum: number, usage: any) => {
                    const supply = supplies.find((s: any) => s.id === usage.supplyId);
                    return costSum + (supply?.costPerUnit || 0) * usage.amount;
                }, 0);
            }, 0);

            const profit = revenue - cost;

            days.push({
                date: dateStr,
                day: date.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'short' }),
                revenue,
                cost,
                profit,
                bookings: dayBookings.length
            });
        }

        return days;
    }, [bookings, supplies, lang]);

    // ==================== 问候语 ====================
    const getGreeting = () => {
        const greetings = {
            morning: { en: "Good morning", zh: "早上好" },
            afternoon: { en: "Good afternoon", zh: "下午好" },
            evening: { en: "Good evening", zh: "晚上好" }
        };

        return greetings[timeOfDay][lang];
    };

    // ==================== 渲染函数 ====================
    const renderKpiCards = () => (
        <div className="grid grid-cols-2 gap-4 mb-6">
            {/* 今日收入卡片 */}
            <div className="bg-gradient-to-br from-blue-500 to-blue-600 text-white p-4 rounded-2xl shadow-lg relative overflow-hidden">
                <div className="absolute top-2 right-2 opacity-20">
                    <DollarSign className="w-16 h-16" />
                </div>
                <div className="relative z-10">
                    <div className="flex items-center justify-between mb-1">
                        <div className="text-sm opacity-90">{lang === 'zh' ? '今日收入' : "Today's Revenue"}</div>
                        <div className={`text-xs px-2 py-1 rounded-full ${dashboardStats.today.revenue > 0 ? 'bg-blue-400/30' : 'bg-white/20'}`}>
                            {dashboardStats.today.bookings.completed} {lang === 'zh' ? '单' : 'bookings'}
                        </div>
                    </div>
                    <div className="text-3xl font-black mb-1">${dashboardStats.today.revenue.toFixed(0)}</div>
                    <div className="text-xs opacity-80 flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" />
                        {lang === 'zh' ? '实时更新' : 'Live updating'}
                    </div>
                </div>
            </div>

            {/* 今日利润卡片 */}
            <div className="bg-gradient-to-br from-green-500 to-emerald-600 text-white p-4 rounded-2xl shadow-lg relative overflow-hidden">
                <div className="absolute top-2 right-2 opacity-20">
                    <TrendingUp className="w-16 h-16" />
                </div>
                <div className="relative z-10">
                    <div className="flex items-center justify-between mb-1">
                        <div className="text-sm opacity-90">{lang === 'zh' ? '今日利润' : "Today's Profit"}</div>
                        <div className="text-xs px-2 py-1 rounded-full bg-white/20">
                            {dashboardStats.today.margin.toFixed(1)}%
                        </div>
                    </div>
                    <div className="text-3xl font-black mb-1">${dashboardStats.today.profit.toFixed(0)}</div>
                    <div className="text-xs opacity-80">
                        {lang === 'zh' ? `成本: $${dashboardStats.today.cost.toFixed(0)}` : `Cost: $${dashboardStats.today.cost.toFixed(0)}`}
                    </div>
                </div>
            </div>
        </div>
    );

    const renderQuickActions = () => (
        <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100 mb-6">
            <div className="grid grid-cols-4 gap-2">
                {quickActions.map((action) => {
                    const Icon = action.icon;
                    const label = lang === 'zh' ? action.labelZh : action.label;

                    return (
                        <button
                            key={action.id}
                            onClick={action.action}
                            className={`flex flex-col items-center p-3 rounded-xl transition-all duration-200 active:scale-95 ${action.bgColor}`}
                        >
                            <div className={`p-2 rounded-lg mb-2 ${action.color} bg-white/50`}>
                                <Icon className="w-5 h-5" />
                            </div>
                            <span className="text-xs font-medium text-gray-700 text-center leading-tight">
                {label}
              </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );

    const renderUpcomingBookings = () => {
        if (dashboardStats.upcomingBookings.length === 0) return null;

        return (
            <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 mb-6">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-gray-800 flex items-center gap-2">
                        <Clock className="w-5 h-5 text-amber-500" />
                        {lang === 'zh' ? '即将开始' : 'Starting Soon'}
                        <span className="text-xs bg-amber-100 text-amber-700 px-2 py-1 rounded-full ml-2">
              {dashboardStats.upcomingBookings.length}
            </span>
                    </h3>
                    <button
                        onClick={() => onSwitchTab?.('calendar')}
                        className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1"
                    >
                        {lang === 'zh' ? '查看全部' : 'View all'} <ChevronRight className="w-3 h-3" />
                    </button>
                </div>

                <div className="space-y-3">
                    {dashboardStats.upcomingBookings.map((booking: any) => {
                        const customer = customers.find((c: any) => c.id === booking.customerId);
                        const [hours, minutes] = booking.time.split(':').map(Number);
                        const bookingTime = new Date();
                        bookingTime.setHours(hours, minutes, 0, 0);
                        const minutesLeft = Math.max(0, Math.round((bookingTime.getTime() - new Date().getTime()) / (1000 * 60)));

                        const VehicleIcon = customer?.vehicleType === 'suv' ? Bus :
                            customer?.vehicleType === 'truck' ? Truck : Car;

                        return (
                            <div
                                key={booking.id}
                                className="flex items-center justify-between p-3 bg-gradient-to-r from-amber-50 to-amber-50/50 rounded-lg border border-amber-100 hover:border-amber-200 transition-colors cursor-pointer"
                                onClick={() => {
                                    onSelectCustomer?.(booking.customerId);
                                    onSwitchTab?.('customers');
                                }}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="relative">
                                        <div className="bg-white p-2 rounded-lg border border-amber-200">
                                            <VehicleIcon className="w-4 h-4 text-amber-600" />
                                        </div>
                                        {minutesLeft <= 15 && (
                                            <div className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
                                                <span className="text-[8px] text-white font-bold">!</span>
                                            </div>
                                        )}
                                    </div>
                                    <div>
                                        <div className="font-bold text-gray-900">{customer?.name || 'Customer'}</div>
                                        <div className="text-xs text-gray-600 flex items-center gap-1">
                                            <Clock className="w-3 h-3" />
                                            {booking.time} • {minutesLeft} {lang === 'zh' ? '分钟后' : 'min'}
                                        </div>
                                    </div>
                                </div>

                                <div className="text-right">
                                    <div className={`text-sm font-bold ${minutesLeft <= 15 ? 'text-red-600 animate-pulse' : 'text-amber-600'}`}>
                                        {minutesLeft <= 5 ? 'NOW' : `${minutesLeft}min`}
                                    </div>
                                    <button
                                        className="text-xs bg-amber-500 text-white px-3 py-1 rounded-lg hover:bg-amber-600 mt-1 transition-colors"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onSelectBooking?.(booking.id);
                                        }}
                                    >
                                        {lang === 'zh' ? '准备' : 'Ready'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    };

    const renderTodoList = () => (
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 mb-6">
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                    {lang === 'zh' ? '今日待办' : 'Today\'s Tasks'}
                    <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full ml-2">
            {todoItems.length}
          </span>
                </h3>
                <button
                    className="text-xs text-gray-500 hover:text-gray-700"
                    onClick={() => {
                        // 标记所有为完成（演示用）
                        alert(lang === 'zh' ? '所有任务已完成！' : 'All tasks completed!');
                    }}
                >
                    {lang === 'zh' ? '全部完成' : 'Mark all done'}
                </button>
            </div>

            <div className="space-y-3">
                {todoItems.slice(0, 4).map((item) => {
                    const getIcon = () => {
                        switch (item.type) {
                            case 'low_stock': return <Package className="w-4 h-4 text-red-500" />;
                            case 'vip_followup': return <Star className="w-4 h-4 text-amber-500" />;
                            case 'booking_confirmation': return <Calendar className="w-4 h-4 text-blue-500" />;
                            default: return <AlertTriangle className="w-4 h-4 text-gray-500" />;
                        }
                    };

                    const getPriorityColor = () => {
                        switch (item.priority) {
                            case 'high': return 'border-l-4 border-l-red-500';
                            case 'medium': return 'border-l-4 border-l-amber-500';
                            case 'low': return 'border-l-4 border-l-blue-500';
                        }
                    };

                    const title = lang === 'zh' ? item.titleZh : item.title;
                    const description = lang === 'zh' ? item.descriptionZh : item.description;

                    return (
                        <div
                            key={item.id}
                            className={`p-3 bg-gray-50 rounded-lg ${getPriorityColor()} hover:bg-gray-100 transition-colors cursor-pointer`}
                            onClick={() => {
                                if (item.customerId) {
                                    onSelectCustomer?.(item.customerId);
                                    onSwitchTab?.('customers');
                                } else if (item.supplyId) {
                                    onSwitchTab?.('supplies');
                                }
                            }}
                        >
                            <div className="flex items-start gap-3">
                                <div className="mt-0.5">
                                    {getIcon()}
                                </div>
                                <div className="flex-1">
                                    <div className="font-medium text-sm text-gray-900">{title}</div>
                                    <div className="text-xs text-gray-600 mt-1">{description}</div>
                                </div>
                                <button
                                    className="text-xs text-gray-400 hover:text-green-600 p-1"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        // 标记为完成
                                        alert(lang === 'zh' ? '任务完成！' : 'Task completed!');
                                    }}
                                >
                                    <CheckCircle2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    );
                })}

                {todoItems.length === 0 && (
                    <div className="text-center py-6 text-gray-400">
                        <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-50" />
                        <div className="text-sm">{lang === 'zh' ? '所有任务已完成！' : 'All tasks completed!'}</div>
                    </div>
                )}
            </div>
        </div>
    );

    const renderWeeklyChart = () => (
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 mb-6">
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-purple-500" />
                    {lang === 'zh' ? '本周收入趋势' : 'Weekly Revenue Trend'}
                </h3>
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                        <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                        <span className="text-xs text-gray-600">{lang === 'zh' ? '收入' : 'Revenue'}</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <div className="w-3 h-3 rounded-full bg-green-500"></div>
                        <span className="text-xs text-gray-600">{lang === 'zh' ? '利润' : 'Profit'}</span>
                    </div>
                </div>
            </div>

            <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={weeklyRevenueData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis
                            dataKey="day"
                            tick={{ fontSize: 10, fill: '#9ca3af' }}
                            axisLine={{ stroke: '#e5e7eb' }}
                        />
                        <YAxis
                            tick={{ fontSize: 10, fill: '#9ca3af' }}
                            axisLine={{ stroke: '#e5e7eb' }}
                            tickFormatter={(value) => `$${value}`}
                        />
                        <Tooltip
                            formatter={(value: any) => [`$${Number(value).toFixed(0)}`, '']}
                            contentStyle={{
                                borderRadius: '8px',
                                border: '1px solid #e5e7eb',
                                fontSize: '12px',
                                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                            }}
                        />
                        <Area
                            type="monotone"
                            dataKey="revenue"
                            stroke="#3b82f6"
                            fill="url(#colorRevenue)"
                            strokeWidth={2}
                        />
                        <Area
                            type="monotone"
                            dataKey="profit"
                            stroke="#10b981"
                            fill="url(#colorProfit)"
                            strokeWidth={2}
                        />
                        <defs>
                            <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                            </linearGradient>
                            <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                    </AreaChart>
                </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-3 gap-2 mt-4">
                <div className="text-center p-2 bg-gray-50 rounded-lg">
                    <div className="text-xs text-gray-500">{lang === 'zh' ? '本周收入' : 'This Week'}</div>
                    <div className="font-bold text-gray-900">
                        ${dashboardStats.week.revenue.toFixed(0)}
                    </div>
                </div>
                <div className="text-center p-2 bg-blue-50 rounded-lg">
                    <div className="text-xs text-blue-600">{lang === 'zh' ? '同比变化' : 'Week over Week'}</div>
                    <div className={`font-bold ${dashboardStats.week.change >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {dashboardStats.week.change >= 0 ? '+' : ''}{dashboardStats.week.change.toFixed(1)}%
                    </div>
                </div>
                <div className="text-center p-2 bg-green-50 rounded-lg">
                    <div className="text-xs text-green-600">{lang === 'zh' ? '本周单数' : 'Bookings'}</div>
                    <div className="font-bold text-green-700">{dashboardStats.week.bookings}</div>
                </div>
            </div>
        </div>
    );

    const renderPackagePopularity = () => {
        if (dashboardStats.packagePopularity.length === 0) return null;

        return (
            <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
                <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-amber-500" />
                    {lang === 'zh' ? '热门套餐排行' : 'Popular Packages'}
                </h3>

                <div className="space-y-3">
                    {dashboardStats.packagePopularity.map((pkg, index) => (
                        <div key={pkg.id} className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold
                  ${index === 0 ? 'bg-amber-100 text-amber-700' :
                                    index === 1 ? 'bg-gray-100 text-gray-700' :
                                        index === 2 ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                                    {index + 1}
                                </div>
                                <div>
                                    <div className="font-medium text-sm">{pkg.name}</div>
                                    <div className="text-xs text-gray-500">{pkg.count} {lang === 'zh' ? '次服务' : 'services'}</div>
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="font-bold">${pkg.revenue.toFixed(0)}</div>
                                <div className="text-xs text-gray-500">
                                    ${(pkg.revenue / pkg.count).toFixed(0)} {lang === 'zh' ? '平均' : 'avg'}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    // ==================== 主渲染 ====================
    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* 问候语和天气 */}
            <div className={`p-4 rounded-xl text-white shadow-lg ${merchantSettings.winterModeActive ? 'bg-gradient-to-br from-cyan-500 to-cyan-600' : merchantSettings.rainModeActive ? 'bg-gradient-to-br from-gray-500 to-gray-600' : 'bg-gradient-to-br from-blue-500 to-blue-600'}`}>
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-xl font-bold">{getGreeting()}!</h1>
                        <p className="text-sm opacity-90 mt-1">
                            {lang === 'zh' ? '今日智能工作台已就绪' : 'Your smart dashboard is ready'}
                        </p>
                    </div>
                    <div className="text-right">
                        <div className="flex items-center gap-2">
                            {merchantSettings.winterModeActive ?
                                <Snowflake className="w-5 h-5" /> :
                                merchantSettings.rainModeActive ?
                                    <CloudRain className="w-5 h-5" /> :
                                    <Sun className="w-5 h-5" />
                            }
                            <span className="font-medium">{weather.temp}°C</span>
                        </div>
                        <div className="text-xs opacity-80 mt-1">
                            {lang === 'zh' ? '伦敦, 安大略省' : 'London, Ontario'}
                        </div>
                    </div>
                </div>
            </div>

            {/* KPI卡片 */}
            {renderKpiCards()}

            {/* 快捷操作 */}
            {renderQuickActions()}

            {/* 主要内容区域 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-6">
                    {renderUpcomingBookings()}
                    {renderTodoList()}
                </div>

                <div className="space-y-6">
                    {renderWeeklyChart()}
                    {renderPackagePopularity()}
                </div>
            </div>

            {/* 底部提示 */}
            <div className="bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-100 rounded-xl p-4 mt-6">
                <div className="flex items-center gap-3">
                    <Zap className="w-5 h-5 text-blue-600" />
                    <div>
                        <div className="font-medium text-blue-800">
                            {lang === 'zh' ? '智能提示' : 'Smart Tip'}
                        </div>
                        <div className="text-sm text-blue-700 mt-1">
                            {lang === 'zh' ?
                                `今日有${dashboardStats.alerts.vipFollowUps}个VIP客户需要跟进，${dashboardStats.alerts.lowStock}个耗材库存不足。` :
                                `You have ${dashboardStats.alerts.vipFollowUps} VIP clients to follow up, ${dashboardStats.alerts.lowStock} supplies running low.`
                            }
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}