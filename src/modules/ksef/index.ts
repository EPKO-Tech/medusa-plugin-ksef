import { Module } from "@medusajs/framework/utils"
import KsefModuleService from "./service"

export const KSEF_MODULE = "ksef"

export default Module(KSEF_MODULE, { service: KsefModuleService })
