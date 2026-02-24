import { Router } from "express";
import { revenueMonthly, revenueWeekly } from "../controllers/reportController.js";
import {verifyAccessToken, requireAdminOrManager} from '../controllers/verifyAccessToken.js';

const router = Router();

router.get("/monthly",verifyAccessToken, requireAdminOrManager, revenueMonthly);
router.get("/weekly",verifyAccessToken, requireAdminOrManager, revenueWeekly);

export default router;
