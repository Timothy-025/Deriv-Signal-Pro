import { Router, type IRouter } from "express";
import healthRouter from "./health";
import instrumentsRouter from "./instruments";
import signalsRouter from "./signals";
import streamRouter from "./stream";

const router: IRouter = Router();

router.use(healthRouter);
router.use(instrumentsRouter);
router.use(signalsRouter);
router.use(streamRouter);

export default router;
