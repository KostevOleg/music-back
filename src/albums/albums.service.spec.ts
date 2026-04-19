import { Test, TestingModule } from '@nestjs/testing';
import { AlbumsService } from './albums.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AlbumsService', () => {
  let service: AlbumsService;
  let prisma: {
    album: {
      findMany: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      album: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AlbumsService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<AlbumsService>(AlbumsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should return albums list from prisma', async () => {
    const albums = [
      { id: 1, title: 'Album One' },
      { id: 2, title: 'Album Two' },
    ];

    prisma.album.findMany.mockResolvedValue(albums);

    const result = await service.findAll();

    expect(prisma.album.findMany).toHaveBeenCalledTimes(1);
    expect(result).toEqual(albums);
  });
});
