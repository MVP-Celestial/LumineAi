import { Router } from "express";
import { authUser } from "../middleware/auth.middleware.js";
import {
    listNewsCategories, news,
    generateImage, listImages, deleteImage,
    library,
} from "../controller/explore.controller.js";
import { createReport } from "../controller/account.controller.js";

const exploreRouter = Router();

exploreRouter.get("/news/categories", authUser, listNewsCategories);
exploreRouter.get("/news", authUser, news); // ?category=top|tech|finance|science

exploreRouter.get("/images", authUser, listImages);
exploreRouter.post("/images", authUser, generateImage);
exploreRouter.delete("/images/:imageId", authUser, deleteImage);

exploreRouter.get("/library", authUser, library);

exploreRouter.post("/reports", authUser, createReport); // Help > Report a problem

export default exploreRouter;
