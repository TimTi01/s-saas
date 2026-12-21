import { Module } from '@nestjs/common'
import { WhatsappGatewayModule } from '../whatsapp/whatsapp-gateway.module.js'
import { AdminController } from './admin.controller.js'
import { AdminService } from './admin.service.js'
import { CostsService } from './costs.service.js'
import { ServiceCompanies } from './service-companies.js'
import { RegistrationController } from './registration.controller.js'

@Module({
  imports: [WhatsappGatewayModule],
  controllers: [AdminController, RegistrationController],
  providers: [AdminService, CostsService, ServiceCompanies],
})
export class AdminModule {}
