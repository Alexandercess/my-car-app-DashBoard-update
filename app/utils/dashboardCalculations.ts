// 计算RFM客户分层
export const calculateRFM = (customers: any[], bookings: any[]) => {
    const today = new Date();

    return customers.map(customer => {
        const customerBookings = bookings.filter((b: any) =>
            b.customerId === customer.id && b.status === 'completed'
        );

        // Recency: 距离上次消费的天数
        const lastVisit = customer.lastVisit ? new Date(customer.lastVisit) : new Date(customer.createdAt);
        const recency = Math.floor((today.getTime() - lastVisit.getTime()) / (1000 * 60 * 60 * 24));

        // Frequency: 消费次数
        const frequency = customer.visitCount || customerBookings.length;

        // Monetary: 消费金额
        const monetary = customer.totalSpent || customerBookings.reduce((sum: number, b: any) => sum + b.total, 0);

        // RFM评分 (1-5分制)
        const rScore = recency <= 30 ? 5 : recency <= 90 ? 4 : recency <= 180 ? 3 : recency <= 365 ? 2 : 1;
        const fScore = frequency >= 10 ? 5 : frequency >= 5 ? 4 : frequency >= 3 ? 3 : frequency >= 2 ? 2 : 1;
        const mScore = monetary >= 2000 ? 5 : monetary >= 1000 ? 4 : monetary >= 500 ? 3 : monetary >= 200 ? 2 : 1;

        // RFM总分和分层
        const rfmScore = rScore * 100 + fScore * 10 + mScore;
        let segment = 'New';

        if (rfmScore >= 555) segment = 'Champion';
        else if (rfmScore >= 444) segment = 'Loyal';
        else if (rfmScore >= 333) segment = 'Potential';
        else if (rfmScore >= 222) segment = 'Need Attention';
        else if (rfmScore >= 111) segment = 'At Risk';

        return {
            ...customer,
            rfm: { rScore, fScore, mScore, rfmScore, segment },
            recency,
            frequency,
            monetary
        };
    });
};

// 预测库存需求
export const predictInventoryNeeds = (supplies: any[], bookings: any[], days: number = 7) => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + days);
    const futureDateStr = futureDate.toISOString().split('T')[0];

    const futureBookings = bookings.filter((b: any) =>
        b.date <= futureDateStr && b.date >= new Date().toISOString().split('T')[0]
    );

    const usageMap = new Map<string, number>();

    futureBookings.forEach((booking: any) => {
        booking.suppliesUsed?.forEach((usage: any) => {
            const current = usageMap.get(usage.supplyId) || 0;
            usageMap.set(usage.supplyId, current + usage.amount);
        });
    });

    return supplies.map(supply => {
        const predictedUsage = usageMap.get(supply.id) || 0;
        const currentStock = supply.currentStock;
        const daysCoverage = predictedUsage > 0 ? Math.floor(currentStock / (predictedUsage / days)) : 999;

        return {
            ...supply,
            predictedUsage,
            daysCoverage,
            needReorder: daysCoverage < 3,
            suggestedOrderQty: Math.max(0, predictedUsage * 1.5 - currentStock)
        };
    });
};

// 计算员工效率
export const calculateStaffEfficiency = (bookings: any[]) => {
    const completedBookings = bookings.filter((b: any) => b.status === 'completed');

    // 按日期分组
    const byDate: Record<string, any> = {};

    completedBookings.forEach((booking: any) => {
        if (!byDate[booking.date]) {
            byDate[booking.date] = {
                date: booking.date,
                bookings: 0,
                revenue: 0,
                duration: 0
            };
        }

        byDate[booking.date].bookings += 1;
        byDate[booking.date].revenue += booking.total;

        // 估算时长（这里应该从套餐数据获取，简化处理）
        byDate[booking.date].duration += 60; // 默认60分钟
    });

    return Object.values(byDate).sort((a: any, b: any) =>
        new Date(b.date).getTime() - new Date(a.date).getTime()
    ).slice(0, 14); // 最近14天
};