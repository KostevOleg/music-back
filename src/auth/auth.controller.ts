import { Body, Controller, Get, Post, UseGuards, Request, Delete } from '@nestjs/common';
import { CreateUserDto } from './dto/register.dto';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { AuthGuard } from '@nestjs/passport';
import { Request as ExpressRequest } from 'express';
import { JwtType } from './dto/jwt-payload';


@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() dto: CreateUserDto) {
    return this.authService.register(dto);
  }
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }
ExpressRequest
  @UseGuards(AuthGuard('jwt-refresh'))
  @Post('refresh')
  refresh(@Request() req) {
    return this.authService.refresh(req.user.sub, req.user.refreshToken);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  returnMe(@Request() req : ExpressRequest & {user :JwtType}) {
    return this.authService.getMe(req.user.sub);
  }

  @UseGuards(AuthGuard('jwt'))
  @Delete('delete-me')
  deleteMe(@Request() req : ExpressRequest & {user : JwtType}) {
    return this.authService.delete(req.user.sub);
  }

  @UseGuards(AuthGuard('jwt-refresh'))
  @Post('logout')
  logout(@Request() req) {
    return this.authService.logout(req.user.sub, req.user.refreshToken);
  }
}
