import {
  Controller,
  Get,
  Delete,
  Param,
  Redirect,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
  Res,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { SocialService } from './social.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../auth/entities/user.entity';

@ApiTags('social')
@Controller('social')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SocialController {
  constructor(
    private readonly socialService: SocialService,
    private readonly configService: ConfigService,
  ) {}

  @Get('accounts')
  @ApiOperation({ summary: 'Get all connected social accounts' })
  getAccounts(@CurrentUser() user: User) {
    return this.socialService.getAccounts(user.id);
  }

  @Get(':provider/connect')
  @ApiOperation({ summary: 'Initiate OAuth connection for a provider' })
  async connect(
    @Param('provider') provider: string,
    @CurrentUser() user: User,
    @Res() res: Response,
  ) {
    const { authUrl } = await this.socialService.initiateConnect(user.id, provider);
    return res.redirect(authUrl);
  }

  @Get(':provider/callback')
  @ApiOperation({ summary: 'OAuth callback handler' })
  async callback(
    @Param('provider') provider: string,
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Res() res: Response,
  ) {
    const frontendUrl = this.configService.get('FRONTEND_URL', 'http://localhost:5173');

    if (error) {
      return res.redirect(`${frontendUrl}/accounts?error=${encodeURIComponent(error)}`);
    }

    if (!code || !state) {
      return res.redirect(`${frontendUrl}/accounts?error=missing_params`);
    }

    try {
      await this.socialService.handleCallback(provider, code, state);
      return res.redirect(`${frontendUrl}/accounts?connected=${provider}`);
    } catch (err) {
      return res.redirect(`${frontendUrl}/accounts?error=${encodeURIComponent(err.message)}`);
    }
  }

  @Delete('accounts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Disconnect a social account' })
  async deleteAccount(@Param('id') id: string, @CurrentUser() user: User) {
    await this.socialService.deleteAccount(user.id, id);
  }
}
