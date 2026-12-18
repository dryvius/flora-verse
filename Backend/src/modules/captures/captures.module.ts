import { Body, Controller, Module, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentUser as Identity } from '../../common/auth/current-user.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CapturesService } from './captures.service.js';
import { ManualCaptureDto } from './manual-capture.dto.js';
import { JournalController } from './journal.controller.js';
import { AdventureService } from '../adventure/adventure.js';

@ApiTags('captures')
@Controller('captures')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
class CapturesController {
  constructor(private readonly captures: CapturesService) {}

  @Post()
  @ApiOperation({ summary: '使用已登记的本人照片手动确认物种并收录' })
  create(@CurrentUser() user: Identity, @Body() input: ManualCaptureDto) {
    return this.captures.create(user.id, input);
  }
}

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CapturesController, JournalController],
  providers: [CapturesService, AdventureService],
})
export class CapturesModule {}
