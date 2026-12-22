const ApiResponse = require('../../utils/response');
const AnalyticsService = require('./analytics.service');
const { analyticsBus } = require('./analytics.events');
const cache = require('../../utils/memoryCache');
const cacheTtl = require('../../config/cache');
const { vietnamIso } = require('../../utils/time');

function rangeParams(query) {
  return {
    range: query.range,
    days: query.days,
    from: query.from,
    to: query.to,
    // Manual refreshes use a unique token so they bypass the short-lived analytics cache.
    refreshToken: query._refresh || undefined
  };
}

/**
 * AnalyticsController - Điều hướng HTTP cho phân tích hành vi real-time & AI dự báo.
 */
class AnalyticsController {
  static async getOverview(req, res, next) {
    try {
      const rp = rangeParams(req.query);
      const data = await cache.getOrSet(
        `analytics:overview:${JSON.stringify(rp)}`,
        cacheTtl.analytics,
        () => AnalyticsService.getBehaviorOverview(rp)
      );
      return ApiResponse.success(res, data, 'Lấy tổng quan hành vi khách hàng thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getConversionFunnel(req, res, next) {
    try {
      const rp = rangeParams(req.query);
      const data = await cache.getOrSet(
        `analytics:funnel:${JSON.stringify(rp)}`,
        cacheTtl.analytics,
        () => AnalyticsService.getConversionFunnel(rp)
      );
      return ApiResponse.success(res, data, 'Lấy phễu chuyển đổi thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getTimeline(req, res, next) {
    try {
      const rp = rangeParams(req.query);
      const data = await cache.getOrSet(
        `analytics:timeline:${JSON.stringify(rp)}`,
        cacheTtl.analytics,
        () => AnalyticsService.getBehaviorTimeline(rp)
      );
      return ApiResponse.success(res, data, 'Lấy biểu đồ xu hướng hành vi thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getAudience(req, res, next) {
    try {
      const q = {
        ...rangeParams(req.query),
        page: req.query.page,
        limit: req.query.limit
      };
      const data = await cache.getOrSet(
        `analytics:audience:${JSON.stringify(q)}`,
        cacheTtl.analytics,
        () => AnalyticsService.getAudienceBreakdown(q)
      );
      return ApiResponse.success(res, data, 'Lấy phân tích thiết bị, nguồn truy cập và trang thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getSearch(req, res, next) {
    try {
      const q = {
        ...rangeParams(req.query),
        page: req.query.page,
        zeroPage: req.query.zeroPage,
        limit: req.query.limit
      };
      const data = await cache.getOrSet(
        `analytics:search:${JSON.stringify(q)}`,
        cacheTtl.analytics,
        () => AnalyticsService.getSearchAnalytics(q)
      );
      return ApiResponse.success(res, data, 'Lấy thống kê tìm kiếm thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getTopProducts(req, res, next) {
    try {
      const q = { ...rangeParams(req.query), page: req.query.page, limit: req.query.limit };
      const result = await cache.getOrSet(
        `analytics:top-products:${JSON.stringify(q)}`,
        cacheTtl.analytics,
        () => AnalyticsService.getTopBehaviorProducts(q)
      );
      return ApiResponse.success(res, result.items, 'Lấy top sản phẩm tương tác thành công', 200, {
        pagination: result.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async getAbandonedCarts(req, res, next) {
    try {
      const data = await AnalyticsService.getAbandonedCarts({
        page: req.query.page,
        limit: req.query.limit,
        status: req.query.status,
        search: req.query.search
      });
      return ApiResponse.success(res, data.items, 'Lấy danh sách giỏ hàng bỏ quên thành công', 200, {
        summary: data.summary,
        pagination: data.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async exportCsv(req, res, next) {
    try {
      const { filename, csv } = await AnalyticsService.exportBehaviorReportCsv(rangeParams(req.query));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(csv);
    } catch (err) {
      next(err);
    }
  }

  static async getRealtime(req, res, next) {
    try {
      const data = await AnalyticsService.getRealtimeSnapshot({
        page: req.query.page,
        limit: req.query.limit,
        eventName: req.query.eventName,
        search: req.query.search
      });
      return ApiResponse.success(res, data, 'Lấy dữ liệu hành vi thời gian thực thành công');
    } catch (err) {
      next(err);
    }
  }

  static streamRealtime(req, res) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, serverTime: vietnamIso() })}\n\n`);

    const onEvent = (payload) => {
      try {
        res.write(`event: behavior\ndata: ${JSON.stringify(payload)}\n\n`);
      } catch (_) {}
    };

    analyticsBus.on('behavior_event', onEvent);
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch (_) {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      analyticsBus.off('behavior_event', onEvent);
    });
  }

  static async aggregateDaily(req, res, next) {
    try {
      const result = await AnalyticsService.runDailyAggregation(req.body?.date || null);
      return ApiResponse.success(res, result, 'Đã tổng hợp dữ liệu hành vi trong ngày thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getProductDetail(req, res, next) {
    try {
      const id = Number(req.params.id);
      if (!id) return ApiResponse.error(res, 'ID sản phẩm không hợp lệ', 400);
      const data = await AnalyticsService.getProductForecastDetail(id);
      return ApiResponse.success(res, data, 'Lấy phân tích chi tiết sản phẩm thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getCustomerJourney(req, res, next) {
    try {
      const id = Number(req.params.id);
      if (!id || id <= 0) return ApiResponse.error(res, 'ID khách hàng không hợp lệ', 400);
      const data = await AnalyticsService.getCustomerJourney(id, {
        eventName: req.query.eventName,
        sessionId: req.query.sessionId,
        productId: req.query.productId,
        from: req.query.from,
        to: req.query.to,
        page: req.query.page,
        limit: req.query.limit
      });
      if (!data.customer) return ApiResponse.error(res, 'Không tìm thấy khách hàng', 404);
      return ApiResponse.success(res, data, 'Lấy hành trình khách hàng thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getForecast(req, res, next) {
    try {
      const days = Number(req.query.days) || 7;
      const data = await AnalyticsService.getCachedForecasts(days, {
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        trend: req.query.trend,
        lowStockOnly: req.query.lowStockOnly === '1',
        highDemandOnly: req.query.highDemandOnly === '1'
      });
      return ApiResponse.success(res, data, 'Lấy dữ liệu dự báo nhu cầu thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getTopPredictedProducts(req, res, next) {
    try {
      const days = Number(req.query.days) || 7;
      const data = await AnalyticsService.getCachedForecasts(days, {
        page: req.query.page,
        limit: req.query.limit || 10
      });
      return ApiResponse.success(res, data, 'Lấy top sản phẩm dự báo bán chạy thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getProductForecast(req, res, next) {
    try {
      const id = Number(req.params.id);
      if (!id) return ApiResponse.error(res, 'ID sản phẩm không hợp lệ', 400);
      const data = await AnalyticsService.getProductForecastDetail(id);
      return ApiResponse.success(res, data, 'Lấy dự báo chi tiết sản phẩm thành công');
    } catch (err) {
      next(err);
    }
  }

  static async getLowStockRisk(req, res, next) {
    try {
      const data = await AnalyticsService.getCachedForecasts(7, {
        page: req.query.page,
        limit: req.query.limit || 10,
        lowStockOnly: true
      });
      return ApiResponse.success(res, data.items, 'Lấy danh sách sản phẩm có nguy cơ thiếu hàng thành công', 200, {
        total: data.pagination.total,
        pagination: data.pagination
      });
    } catch (err) {
      next(err);
    }
  }

  static async getModelPerformance(req, res, next) {
    try {
      const data = await AnalyticsService.getModelPerformance();
      return ApiResponse.success(res, data, 'Lấy lịch sử đánh giá & phiên bản mô hình AI thành công');
    } catch (err) {
      next(err);
    }
  }

  static async rollbackModel(req, res, next) {
    try {
      const { modelVersion } = req.body || {};
      if (!modelVersion) return ApiResponse.error(res, 'modelVersion là bắt buộc', 400);
      const data = await AnalyticsService.rollbackModelVersion(modelVersion);
      return ApiResponse.success(res, data, `Đã rollback mô hình về phiên bản ${modelVersion}`);
    } catch (err) {
      next(err);
    }
  }

  static async runAggregation(req, res, next) {
    try {
      const data = await AnalyticsService.runDailyAggregation();
      return ApiResponse.success(res, data, 'Đã tổng hợp dữ liệu hằng ngày thành công');
    } catch (err) {
      next(err);
    }
  }

  static async triggerPredict(req, res) {
    try {
      await AnalyticsService.runDailyAggregation();
      const data = await AnalyticsService.triggerPythonPredict();
      return ApiResponse.success(res, data, 'Đã chạy dự báo nhu cầu qua Python AI Service');
    } catch (err) {
      return ApiResponse.error(res, `Python AI Service hiện không khả dụng: ${err.message}`, 503);
    }
  }

  static async triggerTrain(req, res) {
    try {
      const data = await AnalyticsService.triggerPythonTrain('MANUAL');
      return ApiResponse.success(res, data, 'Đã thực thi quy trình đánh giá/huấn luyện mô hình');
    } catch (err) {
      return ApiResponse.error(res, `Python AI Service hiện không khả dụng: ${err.message}`, 503);
    }
  }

  static async triggerEvaluate(req, res) {
    try {
      const data = await AnalyticsService.triggerPythonEvaluate();
      return ApiResponse.success(res, data, 'Đã chạy đánh giá sai số mô hình hằng tuần');
    } catch (err) {
      return ApiResponse.error(res, `Python AI Service hiện không khả dụng: ${err.message}`, 503);
    }
  }
}

module.exports = AnalyticsController;
